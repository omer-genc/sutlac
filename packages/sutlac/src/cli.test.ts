import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_CONFIG, serializeConfig } from "./config";

const repo = mkdtempSync(join(tmpdir(), "sutlac-cli-"));
afterAll(() => rmSync(repo, { recursive: true, force: true }));
mkdirSync(join(repo, "docs/tasks"), { recursive: true });
writeFileSync(join(repo, "docs/config.json"), serializeConfig({ ...DEFAULT_CONFIG, prefix: "KES" }));
const file = (n: number) => join(repo, `docs/tasks/KES-${n}.md`);
const write = (n: number, status: string, extra = "") =>
  writeFileSync(file(n), `---\nid: KES-${n}\ntitle: İş ${n}\nstatus: ${status}\ntags: []\npriority: normal\nsprint:\ncreated: 2026-10-01\nclosed:\n${extra}---\n\n## Acceptance\n1. x\n`);
write(1, "in-progress");
write(2, "todo", "after: [KES-1]\n");
write(3, "todo");
write(4, "todo");

const cli = join(import.meta.dir, "cli.ts");
const run = (...args: string[]) => {
  const p = Bun.spawnSync(["bun", cli, ...args], { cwd: repo, stdin: "ignore" });
  return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() };
};
const refs = (out: string) => out.split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split("|")[0]);

test("list beklenen açık işleri son sütunda ve --json'da ayrı alanda verir", () => {
  const lines = run("list").out.split("\n");
  expect(lines[1]).toBe("# task|status|priority|tags|sprint|title|comments|last comment|waits for");
  expect(lines.find((l) => l.startsWith("KES-2|"))).toBe("KES-2|todo|normal|||İş 2|0||KES-1");
  expect(lines.find((l) => l.startsWith("KES-3|"))).toBe("KES-3|todo|normal|||İş 3|0||");
  const json = JSON.parse(run("list", "--json").out) as { tasks: { ref: string; after: string[]; waitsFor: string[] }[] };
  expect(json.tasks.find((t) => t.ref === "KES-2")).toMatchObject({ after: ["KES-1"], waitsFor: ["KES-1"] });
});

test("--ready yalnız başlanabilir işleri verir; beklenen iş kapanınca bekleyen de gelir", () => {
  expect(refs(run("list", "--ready").out)).toEqual(["KES-3", "KES-4"]);
  const before = readFileSync(file(2), "utf8");
  expect(run("set", "KES-1", "status", "done").code).toBe(0);
  expect(readFileSync(file(2), "utf8")).toBe(before);
  expect(refs(run("list", "--ready").out)).toEqual(["KES-2", "KES-3", "KES-4"]);
});

test("set after yazar; olmayan iş ve işin kendisi hata verir, dosya değişmez", () => {
  expect(run("set", "KES-4", "after", "KES-3,KES-2").out.trim()).toBe("KES-4  after: (empty) → KES-3, KES-2");
  const written = readFileSync(file(4), "utf8");
  expect(written).toContain("after: [KES-3, KES-2]\n");
  for (const bad of ["KES-404", "KES-4"]) {
    const r = run("set", "KES-4", "after", bad);
    expect(r.code).toBe(1);
    expect(readFileSync(file(4), "utf8")).toBe(written);
  }
  expect(run("set", "KES-4", "after", "none").out.trim()).toBe("KES-4  after: KES-3, KES-2 → (empty)");
  expect(run("check").code).toBe(0);
});

test("Codex ve Claude aynı repoya tekrar kurulabilir, mevcut kancalar korunur", () => {
  const read = (path: string) => readFileSync(join(repo, path), "utf8");
  mkdirSync(join(repo, ".codex"));
  writeFileSync(join(repo, ".codex/hooks.json"), JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: "command", command: "echo existing" }] }] } }));
  expect(run("skills", "--agent", "unknown").code).toBe(1);
  expect(run("skills", "--agent", "codex", "--no-hooks").code).toBe(0);
  expect(existsSync(join(repo, ".claude/settings.json"))).toBe(false);
  expect(read(".codex/hooks.json")).not.toContain("sutlac");
  for (const name of ["open", "start", "close", "work", "dispatch", "collect"]) {
    expect(read(`.agents/skills/task-${name}/SKILL.md`)).toContain(`name: task-${name}`);
  }
  for (let i = 0; i < 2; i++) expect(run("skills", "--agent", "both").code).toBe(0);
  const hooks = JSON.parse(read(".codex/hooks.json")).hooks;
  expect(hooks.SessionStart).toHaveLength(2);
  expect(hooks.SessionStart[0].hooks[0].command).toBe("echo existing");
  expect(hooks.PreToolUse).toHaveLength(1);
  expect(JSON.parse(read(".claude/settings.json")).hooks.SessionStart).toHaveLength(1);
  expect(read(".claude/skills/task-start/SKILL.md")).toContain("CLAUDE.md");
  const guard = join(repo, ".codex/hooks/sutlac/guard-docs.ts");
  for (const [path, code] of [["docs/tasks/KES-1.md", 2], ["AGENTS.md", 2], ["src/index.ts", 0]] as const) {
    const input = { tool_name: "apply_patch", tool_input: { command: `*** Begin Patch\n*** Update File: ${path}\n*** End Patch` } };
    expect(Bun.spawnSync(["bun", guard], { env: { ...process.env, CLAUDE_PROJECT_DIR: repo }, stdin: Buffer.from(JSON.stringify(input)) }).exitCode).toBe(code);
  }
  const custom = ".agents/skills/task-open/SKILL.md";
  writeFileSync(join(repo, custom), "custom skill");
  expect(run("skills", "--agent", "both").code).toBe(1);
  expect(read(custom)).toBe("custom skill");
});

test("geliştirme ve test kuyrukları ayrılır, aktif ve bağımlı işler alınamaz", () => {
  write(20, "ready-for-test");
  write(21, "in-test");
  write(22, "ready-for-test", "after: [KES-21]\n");
  write(23, "blocked");
  write(24, "todo");
  const ready = (...args: string[]) => refs(run("list", "--ready", ...args).out).filter((ref) => /^KES-2\d$/.test(ref!));
  expect(ready()).toEqual(["KES-24", "KES-20"]);
  expect(ready("--stage", "dev")).toEqual(["KES-24"]);
  expect(ready("--stage", "test")).toEqual(["KES-20"]);
  expect(run("list", "--ready", "--stage", "bad").code).toBe(1);
  expect(run("set", "KES-20", "status", "in-test").code).toBe(0);
  expect(ready("--stage", "test")).toEqual([]);
  expect(run("set", "KES-20", "status", "todo").code).toBe(0);
  expect(ready("--stage", "dev")).toContain("KES-20");
  expect(run("set", "KES-21", "status", "done").code).toBe(0);
  expect(ready("--stage", "test")).toEqual(["KES-22"]);
});
