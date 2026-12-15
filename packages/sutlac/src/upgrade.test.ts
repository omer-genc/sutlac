import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { version } from "../package.json";
import { DEFAULT_CONFIG } from "./config";

let repo: string;
const path = (file: string) => join(repo, file);
const read = (file: string) => readFileSync(path(file), "utf8");
const write = (file: string, text: string) => {
  mkdirSync(dirname(path(file)), { recursive: true });
  writeFileSync(path(file), text);
};
const run = (...args: string[]) => {
  const p = Bun.spawnSync([process.execPath, join(import.meta.dir, "cli.ts"), ...args], {
    cwd: path("docs"), env: { ...process.env, PATH: path("bin") + ":" + process.env.PATH }, stdin: "ignore",
  });
  return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() };
};
const config = "docs/config.json";
const task = "docs/tasks/ABC-1.md";
const old = { ...DEFAULT_CONFIG, prefix: "ABC", extra: "keep", statuses: DEFAULT_CONFIG.statuses
  .filter((s) => s.id !== "in-test")
  .map((s) => s.id === "ready-for-test" ? { ...s, id: "review", label: "QA", color: "teal" } : s) };
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "sutlac upgrade "));
  mkdirSync(path("docs"));
  expect(run("init", "--dir", ".", "--prefix", "ABC").code).toBe(0);
  write(config, JSON.stringify(old));
  write(task, "---\nid: ABC-1\ntitle: Demo\nstatus: review # keep\npriority: normal\ntags: []\ncreated: 2026-01-01\n---\n\n## Acceptance\n1. Works\n\nstatus: review\n");
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

test("önizleme yazmaz, geçiş özel alanları ve metni korur, tekrar çalışır", () => {
  const original = read(task);
  const plan = run("upgrade", "--dry-run", "--agent", "both");
  expect(plan.code).toBe(0);
  expect(plan.out).toContain("docs/tasks/ABC-1.md");
  expect(read(config)).toBe(JSON.stringify(old));
  expect(read(task)).toBe(original);
  expect(existsSync(path(".agents"))).toBe(false);
  expect(existsSync(path(".claude"))).toBe(false);
  const result = run("upgrade", "--agent", "both");
  expect(result.err).toBe("");
  expect(result.code).toBe(0);
  expect(result.out).toContain("sutlac check:");
  expect(read(task)).toBe(original.replace("status: review", "status: ready-for-test"));
  expect(JSON.parse(read(config))).toMatchObject({ extra: "keep", prefix: "ABC" });
  expect(JSON.parse(read(config)).statuses[2]).toMatchObject({ label: "QA", color: "teal", id: "ready-for-test" });
  const before = [config, task, ".codex/hooks.json", ".claude/settings.json"].map(read);
  const again = run("upgrade");
  expect(again.code).toBe(0);
  expect(again.out).toContain("Install: codex");
  expect(again.out).toContain("Install: claude");
  expect([config, task, ".codex/hooks.json", ".claude/settings.json"].map(read)).toEqual(before);
});

test("yalnız kurulu beceriler yenilenir, kancasız kurulum korunur", () => {
  write(".claude/skills/task-start/SKILL.md", "Prefix and project info.");
  expect(run("upgrade").code).toBe(0);
  expect(read(".claude/skills/task-start/SKILL.md")).toContain("ready-for-test");
  expect(existsSync(path(".claude/settings.json"))).toBe(false);
  expect(existsSync(path(".agents"))).toBe(false);
});

test("paket yöneticisi hatasında belgeler değişmez, atlama seçeneği çalışır", () => {
  write("package.json", JSON.stringify({ devDependencies: { sutlac: "^0.5.0" } }));
  write("bin/bun", '#!/bin/sh\necho "$@" > called\nexit 1\n');
  chmodSync(path("bin/bun"), 0o755);
  expect(run("upgrade", "--dry-run").out).toContain(`bun add -D sutlac@${version}`);
  expect(existsSync(path("called"))).toBe(false);
  expect(run("upgrade").code).toBe(1);
  expect(read("called").trim()).toBe(`add -D sutlac@${version}`);
  expect(read(config)).toBe(JSON.stringify(old));
  expect(run("upgrade", "--skip-package").code).toBe(0);
});

test("çakışma ve hatalı seçenekler yazmadan reddedilir", () => {
  write(config, JSON.stringify({ ...old, statuses: [...old.statuses, DEFAULT_CONFIG.statuses[2]] }));
  const before = read(task);
  expect(run("upgrade").err).toContain("Both review");
  expect(run("upgrade", "--dryrun").code).toBe(1);
  expect(run("upgrade", "--agent", "bad").code).toBe(1);
  expect(read(task)).toBe(before);
});
