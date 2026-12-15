#!/usr/bin/env bun
/**
 * sutlac: a command line that uses the repo's `docs/` folder as a task tracker.
 *
 *   sutlac [serve]   opens the UI                  --port 4400 · --no-open · --dir <docs>
 *   sutlac init      scaffolds docs/               --prefix KES · --title "Name" · --dir docs
 *   sutlac list      open tasks (one per line)     --all · --tag <tag> · --ready · --json
 *                    --ready: available for development or test, no open prerequisites [--stage dev|test]
 *   sutlac next      next task number (`KES-13`)
 *   sutlac brief     a few lines for the start of a session: active sprint, started tasks, counts
 *   sutlac set       writes one field of a task    sutlac set KES-12 status in-progress
 *                    fields: status · priority · sprint <n|none> · tags <a,b|none> · after <KES-3,KES-5|none>
 *   sutlac comment   appends a comment to a task   sutlac comment KES-12 "text"   (or text on stdin)
 *   sutlac check     checks that paths and image links in the docs exist in the repo, and that
 *                    task and sprint files are well-formed (valid values, dates, sections)
 *   sutlac upgrade   update package, docs and installed skills [--dry-run] [--agent claude|codex|both] [--skip-package]
 *   sutlac skills    install skills and hooks [--agent claude|codex|both] [--no-hooks] [--to <Claude directory>]
 *
 * Folder: `--dir` (or DOCS_DIR); otherwise the first `docs/config.json` found walking up from the current folder.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { checkCodexSkills, installCodexSkills } from "./codex";
import { brief } from "./brief";
import { runCheck } from "./check";
import { isReady, openRefs, waitingOn } from "./deps";
import { DEFAULT_CONFIG, normalizeConfig, serializeConfig } from "./config";
import { DocStore } from "./docs";
import { findRoot, loadConfig, start } from "./server";
import { upgrade } from "./upgrade";
import { addComment, setTaskField } from "./write";

const PKG = resolve(import.meta.dir, "..");
const argv = process.argv.slice(2);
const cmd = argv[0] && !argv[0].startsWith("-") ? argv[0] : "serve";
const args = cmd === argv[0] ? argv.slice(1) : argv;
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const has = (name: string) => args.includes(name);
const root = () => findRoot(flag("--dir") ?? process.env.DOCS_DIR);
/** Değer alan seçenekler; konumsal argümanlar ayıklanırken değerleriyle birlikte atlanır. */
const VALUE_FLAGS = new Set(["--dir", "--port", "--prefix", "--title", "--tag", "--to"]);
function positionals(): string[] {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (VALUE_FLAGS.has(a)) i++;
    else if (!a.startsWith("--")) out.push(a);
  }
  return out;
}

function fail(msg: string): never {
  console.error(`sutlac: ${msg}`);
  process.exit(1);
}

/** `KES-12` → docs klasörü, ayarlar ve iş dosyasının yolu; iş yoksa ya da numara öneke uymuyorsa hata. */
function taskFile(ref: string | undefined, usage: string) {
  if (!ref) fail(`usage: ${usage}`);
  const dir = root();
  const cfg = loadConfig(join(dir, "config.json"));
  if (!new RegExp(`^${cfg.prefix}-\\d+$`).test(ref)) fail(`"${ref}" is not a task number (expected ${cfg.prefix}-N)`);
  const file = join(dir, "tasks", `${ref}.md`);
  if (!existsSync(file)) fail(`${ref} does not exist (${relative(process.cwd(), file)})`);
  return { dir, cfg, file };
}

/** Yoksa yazar; varsa dokunmaz. Yazdıysa true. */
function writeNew(file: string, content: string): boolean {
  if (existsSync(file)) return false;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  return true;
}

function templateFiles(dir: string, base = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? templateFiles(join(dir, e.name), base) : [relative(base, join(dir, e.name))],
  );
}

const commands: Record<string, () => void | Promise<void>> = {
  serve() {
    const assets = join(PKG, "dist");
    if (!existsSync(join(assets, "index.html"))) {
      fail(`the UI is not built (${assets} is missing). Run \`bun run build\` in the package folder, or \`bun run dev\` while developing.`);
    }
    start({ root: root(), port: Number(flag("--port") ?? process.env.DOCS_PORT ?? 4400), open: !has("--no-open"), assets });
  },

  init() {
    const dir = resolve(flag("--dir") ?? "docs");
    const prefix = flag("--prefix") ?? DEFAULT_CONFIG.prefix;
    const title = flag("--title") ?? DEFAULT_CONFIG.title;
    const config = normalizeConfig({ ...DEFAULT_CONFIG, prefix, title });
    const rel = relative(process.cwd(), dir) || ".";
    const written: string[] = [];
    if (writeNew(join(dir, "config.json"), serializeConfig(config))) written.push("config.json");
    const tpl = join(PKG, "templates", "docs");
    for (const f of templateFiles(tpl)) {
      const text = readFileSync(join(tpl, f), "utf8").replaceAll("{{PREFIX}}", config.prefix).replaceAll("{{DOCS}}", rel);
      if (writeNew(join(dir, f), text)) written.push(f);
    }
    for (const d of ["tasks", "sprints", "knowledge", "decisions", "images"]) mkdirSync(join(dir, d), { recursive: true });
    console.log(written.length ? `${rel}/ set up: ${written.join(", ")}` : `${rel}/ is already set up; no files changed.`);
    console.log(`\n  UI:     bunx sutlac\n  Skills: bunx sutlac skills --agent both   (Claude Code + Codex)\n`);
  },

  list() {
    const dir = root();
    const cfg = loadConfig(join(dir, "config.json"));
    const store = new DocStore(dir, cfg.prefix);
    const closed = new Set(cfg.statuses.filter((s) => s.closed).map((s) => s.id));
    const order = new Map(cfg.statuses.map((s, i) => [s.id, i]));
    const tag = flag("--tag");
    const stage = flag("--stage");
    if ((stage !== undefined && stage !== "dev" && stage !== "test") || (has("--stage") && (!has("--ready") || !stage))) {
      return fail("use --ready --stage dev or --ready --stage test");
    }
    const all = store.list();
    const open = openRefs(cfg, all);
    const tasks = all
      .filter((d) => d.kind === "task" && (has("--all") || !closed.has(d.status ?? "")) && (!tag || d.tags.includes(tag)))
      .filter((d) => !has("--ready") || isReady(cfg, d, open, stage))
      .sort((a, b) => (order.get(a.status ?? "") ?? 99) - (order.get(b.status ?? "") ?? 99) || (a.num ?? 0) - (b.num ?? 0))
      .map((d) => {
        const last = store.get(d.path)?.commentList.at(-1)?.at ?? "";
        return { ref: d.ref, status: d.status, priority: d.priority, tags: d.tags, sprint: d.sprint, title: d.title, comments: d.comments, lastComment: last, after: d.after, waitsFor: waitingOn(d, open) };
      });
    const sprint = all.find((d) => d.kind === "sprint" && !d.closed);
    if (has("--json")) {
      console.log(JSON.stringify({ sprint: sprint ? { num: sprint.num, title: sprint.title, end: sprint.end } : null, tasks }, null, 2));
      return;
    }
    console.log(`# active sprint: ${sprint ? `${sprint.num} ${sprint.title}` : "none"}`);
    console.log("# task|status|priority|tags|sprint|title|comments|last comment|waits for");
    for (const t of tasks) {
      console.log([t.ref, t.status, t.priority, t.tags.join(","), t.sprint ?? "", t.title, t.comments, t.lastComment, t.waitsFor.join(",")].join("|"));
    }
  },

  next() {
    const dir = root();
    const { prefix } = loadConfig(join(dir, "config.json"));
    const re = new RegExp(`^${prefix}-(\\d+)\\.md$`);
    const tasks = join(dir, "tasks");
    const nums = existsSync(tasks) ? readdirSync(tasks).map((f) => Number(f.match(re)?.[1] ?? 0)) : [];
    console.log(`${prefix}-${Math.max(0, ...nums) + 1}`);
  },

  brief() {
    const dir = root();
    const cfg = loadConfig(join(dir, "config.json"));
    console.log(brief(new DocStore(dir, cfg.prefix).list(), cfg));
  },

  set() {
    const usage = "sutlac set <task> <status|priority|sprint|tags|after> <value>";
    const [ref, field, ...rest] = positionals();
    const { dir, cfg, file } = taskFile(ref, usage);
    if (!field) fail(`usage: ${usage}`);
    const src = readFileSync(file, "utf8");
    const { out, changes } = setTaskField(src, cfg, field, rest.join(" "), {
      ref,
      sprintExists: (n) => existsSync(join(dir, "sprints", `sprint-${n}.md`)),
      taskExists: (r) => existsSync(join(dir, "tasks", `${r}.md`)),
    });
    if (out !== src) writeFileSync(file, out);
    console.log(changes.length ? `${ref}  ${changes.join(" · ")}` : `${ref}  ${field} unchanged`);
  },

  async comment() {
    const [ref, ...rest] = positionals();
    const { file } = taskFile(ref, 'sutlac comment <task> "text"   (or pipe the text on stdin)');
    const text = rest.length ? rest.join(" ") : process.stdin.isTTY ? "" : await Bun.stdin.text();
    const { out, at } = addComment(readFileSync(file, "utf8"), text);
    writeFileSync(file, out);
    console.log(`${ref}  comment added · ${at}`);
  },

  async upgrade() {
    for (let i = 0; i < args.length; i++) {
      const arg = args[i]!;
      if (arg === "--agent" || arg === "--dir") {
        const value = args[++i];
        if (!value || value.startsWith("--") || (arg === "--agent" && !["claude", "codex", "both"].includes(value))) fail(`invalid value for ${arg}`);
      } else if (arg !== "--dry-run" && arg !== "--skip-package") fail(`unknown upgrade option: ${arg}`);
    }
    upgrade(root(), {
      dryRun: has("--dry-run"), skipPackage: has("--skip-package"), agent: flag("--agent"),
      install: (repo, codex, hooks) => installSkills(codex, repo, hooks),
    });
    if (!has("--dry-run")) await commands.check!();
  },

  check() {
    const dir = root();
    const repo = dirname(dir);
    const { findings, problems, files, docs, records } = runCheck(repo, relative(repo, dir));
    if (findings.length) {
      console.error(`${findings.length} path(s) in the docs do not exist in the repo:\n`);
      for (const f of findings) console.error(`  ${f.file}:${f.line}  \`${f.path}\``);
      console.error(`\nFix the path; if it is intentionally absent from the repo, add it to ${relative(repo, dir)}/.checkignore.\n`);
    }
    if (problems.length) {
      console.error(`${problems.length} problem(s) in task and sprint files:\n`);
      for (const p of problems) console.error(`  ${p.file}:${p.line}  ${p.message}`);
      console.error("\nFix the file by hand, or write the field with `sutlac set <task> <field> <value>`.");
    }
    if (findings.length || problems.length) process.exit(1);
    console.log(`sutlac check: paths in ${files} file(s) and image links in ${docs} doc(s) all exist in the repo; ${records} task and sprint file(s) are well-formed.`);
  },

  /** Eklenti kullanmayanlar için: skill'ler `.claude/skills/`e, hook'lar `.claude/hooks/sutlac/`e ve settings.json'a. */
  skills() {
    const agent = has("--agent") ? flag("--agent") : "claude";
    if (agent !== "claude" && agent !== "codex" && agent !== "both") fail("expected --agent claude, codex or both");
    if (has("--to") && agent !== "claude") fail("--to is only supported for Claude");
    if (agent !== "claude") checkCodexSkills(resolve(".agents"));
    if (agent !== "codex") installSkills(false);
    if (agent !== "claude") installSkills(true);
  },

  help() {
    console.log(readFileSync(import.meta.path, "utf8").match(/\/\*\*\n([\s\S]*?)\n \*\//)![1]!.replace(/^ \* ?/gm, ""));
  },
};

const run = commands[cmd === "--help" || has("--help") || has("-h") ? "help" : cmd];
if (!run) fail(`unknown command "${cmd}". See \`sutlac help\``);
try {
  await run();
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}

function installSkills(codex: boolean, repo = process.cwd(), hooks = !has("--no-hooks")) {
  const claude = resolve(repo, flag("--to") ?? ".claude");
  if (codex) installCodexSkills(join(repo, ".agents"));
  else for (const name of readdirSync(join(PKG, "skills"))) {
    cpSync(join(PKG, "skills", name), join(claude, "skills", name), { recursive: true });
    console.log(`skill: ${relative(process.cwd(), join(claude, "skills", name))}`);
  }
  if (!hooks) return;
  const hookDir = join(codex ? join(repo, ".codex") : claude, "hooks", "sutlac");
  mkdirSync(hookDir, { recursive: true });
  for (const f of readdirSync(join(PKG, "hooks")).filter((f) => /\.(sh|ts)$/.test(f))) cpSync(join(PKG, "hooks", f), join(hookDir, f));
  // Eklentinin hooks.json'u, yollar proje klasörüne çevrilerek settings.json'a eklenir (bir kez).
  const settingsFile = codex ? join(repo, ".codex/hooks.json") : join(claude, "settings.json");
  const settings = existsSync(settingsFile) ? JSON.parse(readFileSync(settingsFile, "utf8")) : {};
  const raw = readFileSync(join(PKG, "hooks", "hooks.json"), "utf8").replaceAll("${CLAUDE_PLUGIN_ROOT}/hooks/", "$CLAUDE_PROJECT_DIR/.claude/hooks/sutlac/");
  const command = (script: string) => ({ type: "command", command: `bash "$(git rev-parse --show-toplevel)/.codex/hooks/sutlac/${script}.sh" codex` });
  const ours = (codex ? {
    SessionStart: [{ hooks: [command("session-start")] }],
    PreToolUse: [{ matcher: "^(Bash|apply_patch)$", hooks: [command("guard-docs")] }],
  } : JSON.parse(raw).hooks) as Record<string, { hooks: { command: string }[] }[]>;
  settings.hooks ??= {};
  let added = 0;
  for (const [event, entries] of Object.entries(ours)) {
    const list: { hooks?: { command?: string }[] }[] = (settings.hooks[event] ??= []);
    for (const entry of entries) {
      const command = entry.hooks[0]!.command;
      if (list.some((e) => e.hooks?.some((h) => h.command === command))) continue;
      list.push(entry);
      added++;
    }
  }
  writeFileSync(settingsFile, `${JSON.stringify(settings, null, 2)}\n`);
  console.log(`hook: ${relative(process.cwd(), hookDir)}/ · added ${added} entries to ${settingsFile}`);
}
