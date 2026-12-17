import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { checkCodexSkills } from "./codex";
import { DEFAULT_CONFIG, normalizeConfig, type Status } from "./config";
import { parseFrontmatter } from "./docs";
import { setFields } from "./edit";
import { version } from "../package.json";

const read = (path: string) => readFileSync(path, "utf8");
const json = (path: string) => JSON.parse(read(path));
type Agent = "codex" | "claude";

function packageCommand(repo: string): string[] | undefined {
  const file = join(repo, "package.json");
  if (!existsSync(file)) return;
  const pkg = json(file);
  const dev = pkg.devDependencies?.sutlac;
  const spec = dev ?? pkg.dependencies?.sutlac;
  if (!spec) return;
  // Yerel paketleri, çalışma alanlarını ve özel kaynakları npm sürümüyle değiştirme.
  if (!/^(latest|[~^]?\d+\.\d+\.\d+)$/.test(spec)) {
    throw new Error(`Unsupported sutlac dependency "${spec}". Use --skip-package to keep it.`);
  }
  const installed = join(repo, "node_modules/sutlac/package.json");
  const current = existsSync(installed) ? json(installed).version : undefined;
  const requested = spec.replace(/^[~^]/, "");
  if ((current && Bun.semver.order(current, version) > 0) || (requested !== "latest" && Bun.semver.order(requested, version) > 0)) {
    throw new Error("Refusing to downgrade sutlac. Run bunx sutlac@latest upgrade.");
  }
  if (current === version && (requested === version || spec === "latest")) return;
  const locks: Record<string, string[]> = {
    bun: ["bun.lock", "bun.lockb"], npm: ["package-lock.json"], yarn: ["yarn.lock"], pnpm: ["pnpm-lock.yaml"],
  };
  const detected = Object.keys(locks).filter((key) => locks[key]!.some((f) => existsSync(join(repo, f))));
  const manager = pkg.packageManager?.split("@")[0] ?? detected[0] ?? "bun";
  if (!Object.hasOwn(locks, manager) || detected.some((key) => key !== manager)) {
    throw new Error("Ambiguous or unsupported package manager. Use --skip-package to manage sutlac separately.");
  }
  return [manager, manager === "npm" ? "install" : "add", ...(dev ? ["-D"] : []), `sutlac@${version}`];
}

// Yalnızca eski şablondan değişmeden kalan satırları güncelle.
const oldFlow = "- Status flow: `todo` → `in-progress` → `review` → `done`. `review`: the code is finished and committed, the checks are green; Acceptance still has to be tried in the real environment or is waiting for the user's approval. Once the user has tried it they drag it to `done` on the board; if a problem turns up, the task goes back to `in-progress`. `/task-close` applies the rule.";
function updateGuides(dir: string, files: Map<string, string>) {
  const flow = read(join(import.meta.dir, "../templates/docs/tasks/README.md")).split("\n").find((l) => l.startsWith("- Default flow:"));
  for (const guide of ["README.md", "tasks/README.md"]) {
    const file = join(dir, guide);
    if (!existsSync(file)) continue;
    const src = read(file);
    const out = src.split(/(\r?\n)/).map((line) => {
      if (line === oldFlow && flow) return flow;
      if (line.startsWith("bunx sutlac list --ready ")) return line.replace("# not started and not waiting for an open task", "# available for development or testing");
      if (line.startsWith("grep -l '^status: review' ") && line.endsWith("# waiting to be tried")) return line.replace("status: review", "status: ready-for-test");
      if (line.startsWith("`bunx sutlac check` fails when")) return line.replace("`in-progress` or `review`", "`in-progress`, `ready-for-test` or `in-test`");
      return line;
    }).join("");
    if (out !== src) files.set(file, out);
  }
}

/** 0.4-0.7 şablonundaki `sprints/README.md`; elle değiştirilmemişse planlanan sprintleri anlatan yenisiyle değişir. */
const OLD_SPRINT_GUIDE = "c4615a4be9020de56a36a05a163a11183e03011cc545bf564a80676f7830ec6c";
function updateSprintGuide(dir: string, prefix: string, files: Map<string, string>) {
  const file = join(dir, "sprints/README.md");
  if (!existsSync(file)) return;
  const docs = relative(dirname(dir), dir);
  const asTemplate = read(file)
    .replaceAll(`\`${docs}/tasks/${prefix}-N.md\``, "`{{DOCS}}/tasks/{{PREFIX}}-N.md`")
    .replaceAll(`- ${prefix}-120 `, "- {{PREFIX}}-120 ");
  if (new Bun.CryptoHasher("sha256").update(asTemplate).digest("hex") !== OLD_SPRINT_GUIDE) return;
  const next = read(join(import.meta.dir, "../templates/docs/sprints/README.md"));
  files.set(file, next.replaceAll("{{PREFIX}}", prefix).replaceAll("{{DOCS}}", docs));
}

function migration(dir: string) {
  const files = new Map<string, string>();
  const config = join(dir, "config.json");
  const raw = json(config);
  const cfg = normalizeConfig(raw);
  updateSprintGuide(dir, cfg.prefix, files);
  const statuses: Status[] = raw.statuses ?? [];
  const old = statuses.find((s) => s.id === "review");
  const ready = statuses.find((s) => s.id === "ready-for-test");
  if (!old && !ready && raw.statuses) return files;
  if (old && ready) throw new Error("Both review and ready-for-test exist. Resolve the status mapping before upgrading.");
  if (old?.closed || ready?.closed || statuses.some((s) => s.id === "in-test" && s.closed)) {
    throw new Error("Custom closed test statuses detected. Resolve the status mapping before upgrading.");
  }
  const defaults = DEFAULT_CONFIG.statuses;
  if (old) {
    old.id = "ready-for-test";
    if (old.label === "Review / Test" || old.label === "Review") old.label = "Ready for Test";
    if (old.color === "purple") old.color = "orange";
  }
  const addTest = !!raw.statuses && !statuses.some((s) => s.id === "in-test");
  if (addTest) statuses.splice(statuses.findIndex((s) => s.id === "ready-for-test") + 1, 0, defaults.find((s) => s.id === "in-test")!);
  if (old || addTest) {
    normalizeConfig(raw);
    files.set(config, JSON.stringify(raw, null, 2) + "\n");
  }
  updateGuides(dir, files);
  const tasks = join(dir, "tasks");
  if (existsSync(tasks)) {
    for (const entry of readdirSync(tasks, { withFileTypes: true })) {
      if (!entry.isFile() || !new RegExp(`^${cfg.prefix}-\\d+\\.md$`).test(entry.name)) continue;
      const path = join(tasks, entry.name);
      const src = read(path);
      if (parseFrontmatter(src).fields.status === "review") files.set(path, setFields(src, { status: "ready-for-test" }));
    }
  }
  return files;
}

function integrations(repo: string, requested?: string) {
  const plans: { agent: Agent; hooks: boolean }[] = [];
  for (const agent of ["claude", "codex"] as const) {
    if (requested && requested !== "both" && requested !== agent) continue;
    const codex = agent === "codex";
    const root = join(repo, codex ? ".agents" : ".claude");
    const settings = join(repo, codex ? ".codex/hooks.json" : ".claude/settings.json");
    const hooks = existsSync(settings) && read(settings).includes("/hooks/sutlac/");
    const skills = readdirSync(join(import.meta.dir, "../skills")).map((name) => join(root, "skills", name, "SKILL.md"));
    const existing = skills.filter((path) => existsSync(path));
    const marker = codex ? "<!-- Generated by sutlac skills" : "Prefix and project info.";
    if (!requested && !hooks && !existing.some((file) => read(file).includes(marker))) continue;
    if (codex) checkCodexSkills(root);
    else for (const path of existing) {
      if (!read(path).includes(marker)) throw new Error(`Refusing to overwrite an unrelated skill: ${path}`);
    }
    const withHooks = hooks || (!!requested && !existing.length);
    if (withHooks && existsSync(settings)) json(settings);
    plans.push({ agent, hooks: withHooks });
  }
  return plans;
}

export function upgrade(dir: string, options: {
  agent?: string;
  dryRun: boolean;
  skipPackage: boolean;
  install: (repo: string, codex: boolean, hooks: boolean) => void;
}) {
  const repo = dirname(dir);
  const files = migration(dir);
  const agents = integrations(repo, options.agent);
  const command = options.skipPackage ? undefined : packageCommand(repo);
  console.log(`${options.dryRun ? "Dry run: " : ""}sutlac ${version} in ${repo}`);
  console.log("Package:", command?.join(" ") ?? "unchanged (current, not declared or skipped)");
  for (const path of files.keys()) console.log("Update:", relative(repo, path));
  for (const { agent, hooks } of agents) console.log("Install:", agent, hooks ? "skills and hooks" : "skills only");
  console.log("Validate: sutlac check");
  if (options.dryRun) return;
  if (command) {
    const before = new Map([...files.keys()].map((path) => [path, read(path)]));
    const result = Bun.spawnSync(command, { cwd: repo, stdout: "inherit", stderr: "inherit" });
    if (result.exitCode !== 0) throw new Error("Package update failed. Docs and integrations were not changed.");
    for (const [path, original] of before) {
      if (read(path) !== original) throw new Error(`${path} changed during installation. Run upgrade again.`);
    }
  }
  for (const [path, content] of files) writeFileSync(path, content);
  for (const { agent, hooks } of agents) options.install(repo, agent === "codex", hooks);
}
