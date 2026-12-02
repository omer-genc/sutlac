import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MESSAGE, blocks } from "../hooks/guard-docs";

const root = "/repo/wt";
const edit = (file_path: string, tool_name = "Edit") => blocks({ tool_name, tool_input: { file_path } }, root);
const bash = (command: string) => blocks({ tool_name: "Bash", tool_input: { command } }, root);

describe("blocks", () => {
  test("docs/ altına ve kök CLAUDE.md'ye dosya yazımı engellenir; dışı serbest", () => {
    expect(edit("/repo/wt/docs/tasks/KES-1.md")).toBe(true);
    expect(edit("/repo/wt/docs/knowledge/a.md", "Write")).toBe(true);
    expect(edit("/repo/wt/CLAUDE.md")).toBe(true);
    expect(blocks({ tool_name: "NotebookEdit", tool_input: { notebook_path: "/repo/wt/docs/a.ipynb" } }, root)).toBe(true);
    expect(blocks({ tool_name: "Write", cwd: "/repo/wt", tool_input: { file_path: "docs/x.md" } }, root)).toBe(true);
    expect(edit("/repo/wt/docs/../docs/tasks/KES-1.md")).toBe(true);

    expect(edit("/repo/wt/src/a.ts")).toBe(false);
    expect(edit("/repo/wt/apps/api/CLAUDE.md")).toBe(false);
    expect(edit("/repo/wt/apps/api/docs/a.md")).toBe(false);
    expect(edit("/repo/wt/.worktree/report.md", "Write")).toBe(false);
    expect(edit("/repo/main/docs/tasks/KES-1.md")).toBe(false);
  });

  test("docs/ altına yazan kabuk komutları engellenir", () => {
    for (const cmd of [
      "echo x > docs/tasks/KES-1.md",
      "echo x >> docs/tasks/KES-1.md",
      "date | tee docs/a.md",
      "date | tee -a docs/a.md",
      "sed -i '' 's/todo/done/' docs/tasks/KES-1.md",
      "perl -pi -e 's/a/b/' docs/tasks/KES-1.md",
      "mv docs/a.md docs/b.md",
      "cp src/a.md docs/knowledge/a.md",
      "rm -rf docs/tasks",
      "touch docs/tasks/KES-9.md",
      "git mv docs/a.md docs/b.md",
      "git rm docs/a.md",
      "cd src && rm ../x; rm ./CLAUDE.md",
      "sed -i '' 's/a/b/' CLAUDE.md",
    ]) {
      expect([cmd, bash(cmd)]).toEqual([cmd, true]);
    }
  });

  test("docs/'u yalnız okuyan ve dışına yazan komutlar engellenmez", () => {
    for (const cmd of [
      "cat docs/tasks/KES-1.md",
      "grep -l '^status: todo' docs/tasks/KES-*.md",
      "ls docs/tasks | wc -l",
      "echo x > .worktree/report.md",
      "rm -rf dist && bun run build",
      "git add src && git commit -m 'docs: x'",
      "cat docs/a.md | tee /tmp/a.md",
      "sed -n 1,5p docs/tasks/KES-1.md",
    ]) {
      expect([cmd, bash(cmd)]).toEqual([cmd, false]);
    }
  });
});

describe("guard-docs.sh", () => {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), "sutlac-guard-")));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));
  const main = join(tmp, "main");
  const wt = join(tmp, "wt");
  mkdirSync(join(main, "docs"), { recursive: true });
  writeFileSync(join(main, "docs/a.md"), "a\n");
  const git = (...args: string[]) => Bun.spawnSync(["git", "-C", main, "-c", "user.name=t", "-c", "user.email=t@t", ...args]);
  git("init", "-q");
  git("add", "-A");
  git("commit", "-qm", "init");
  git("worktree", "add", "-q", wt, "-b", "wt");

  const hook = join(import.meta.dir, "../hooks/guard-docs.sh");
  const run = (dir: string, input: object, path = process.env.PATH!) => {
    const p = Bun.spawnSync(["bash", hook], { stdin: Buffer.from(JSON.stringify(input)), env: { ...process.env, PATH: path, CLAUDE_PROJECT_DIR: dir } });
    return { code: p.exitCode, err: p.stderr.toString().trim() };
  };
  const write = (dir: string) => ({ tool_name: "Edit", tool_input: { file_path: join(dir, "docs/a.md") } });

  test("worktree'de engeller ve yönlendirme mesajını basar; ana checkout'ta engellemez", () => {
    expect(run(wt, write(wt))).toEqual({ code: 2, err: MESSAGE });
    expect(run(wt, { tool_name: "Bash", tool_input: { command: "echo x >> docs/a.md" } })).toEqual({ code: 2, err: MESSAGE });
    expect(run(wt, { tool_name: "Write", tool_input: { file_path: join(wt, "src/a.ts") } })).toEqual({ code: 0, err: "" });
    expect(run(wt, { tool_name: "Bash", tool_input: { command: "cat docs/a.md" } })).toEqual({ code: 0, err: "" });
    expect(run(main, write(main))).toEqual({ code: 0, err: "" });
  });

  test("bun yoksa sessiz kalmaz: korumanın kapalı olduğunu ve nedenini söyler", () => {
    const r = run(wt, write(wt), "/usr/bin:/bin");
    expect(r.code).toBe(0);
    expect(r.err).toContain("the docs guard is OFF");
    expect(r.err).toContain("bun was not found on PATH");
    expect(run(main, write(main), "/usr/bin:/bin")).toEqual({ code: 0, err: "" });
  });
});
