import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { splitDoc } from "./body";
import { DEFAULT_CONFIG, serializeConfig } from "./config";
import { addComment, setTaskField } from "./write";

const cfg = { ...DEFAULT_CONFIG, prefix: "KES", tags: [{ id: "api", label: "API", color: "blue" as const }, { id: "web", label: "Web", color: "teal" as const }] };
const task = `---
id: KES-9
title: Örnek iş
status: todo          # config.json > statuses
tags: []
priority: normal
sprint:
created: 2026-10-01
closed:
---

## Context
Gövde.

## Acceptance
1. Bir iddia.
`;
const noSprint = {};

describe("setTaskField", () => {
  test("durum değişince yalnız status satırı değişir", () => {
    const { out, changes } = setTaskField(task, cfg, "status", "in-progress", noSprint);
    const a = task.split("\n");
    const b = out.split("\n");
    expect(b.length).toBe(a.length);
    expect(b.filter((l, i) => l !== a[i])).toEqual(["status: in-progress          # config.json > statuses"]);
    expect(changes).toEqual(["status: todo → in-progress"]);
  });

  test("geçersiz değer geçerlileri sayarak fırlatır", () => {
    expect(() => setTaskField(task, cfg, "status", "doing", noSprint)).toThrow('"doing" is not a valid status; valid: todo, in-progress, ready-for-test, in-test, blocked, done, cancelled');
    expect(() => setTaskField(task, cfg, "priority", "urgent", noSprint)).toThrow("valid: high, normal, low");
    expect(() => setTaskField(task, cfg, "tags", "api,mobil", noSprint)).toThrow('"mobil" is not a valid tag; valid: api, web');
    expect(() => setTaskField(task, cfg, "title", "x", noSprint)).toThrow("settable fields: status, priority, sprint, tags, after");
  });

  test("kapalı duruma geçiş closed'u bugünle doldurur, açığa dönüş boşaltır", () => {
    const today = new Date().toLocaleDateString("sv-SE");
    const done = setTaskField(task, cfg, "status", "done", noSprint);
    expect(done.out).toContain(`closed: ${today}\n`);
    expect(done.changes).toEqual(["status: todo → done", `closed: (empty) → ${today}`]);
    const back = setTaskField(done.out, cfg, "status", "in-progress", noSprint);
    expect(back.out).toContain("closed:\n");
    expect(back.changes).toEqual(["status: done → in-progress", `closed: ${today} → (empty)`]);
  });

  test("priority, sprint ve tags yazılır; none boşaltır", () => {
    expect(setTaskField(task, cfg, "priority", "high", noSprint).out).toContain("priority: high\n");
    expect(setTaskField(task, cfg, "tags", "api, web", noSprint).out).toContain("tags: [api, web]\n");
    const inSprint = setTaskField(task, cfg, "sprint", "3", { sprintExists: (n) => n === 3 });
    expect(inSprint.out).toContain("sprint: 3\n");
    expect(setTaskField(inSprint.out, cfg, "sprint", "none", noSprint).out).toContain("sprint:\n");
    expect(() => setTaskField(task, cfg, "sprint", "4", { sprintExists: (n) => n === 3 })).toThrow("sprint 4 does not exist");
    expect(() => setTaskField(task, cfg, "sprint", "next", noSprint)).toThrow("is not a sprint number");
  });
});

describe("after", () => {
  const ctx = { ref: "KES-9", taskExists: (r: string) => r === "KES-3" || r === "KES-5" || r === "KES-9" };

  test("alan yoksa eklenir, liste olarak yazılır; none boşaltır", () => {
    const set = setTaskField(task, cfg, "after", "KES-3, KES-5", ctx);
    expect(set.out).toContain("closed:\nafter: [KES-3, KES-5]\n---");
    expect(set.changes).toEqual(["after: (empty) → KES-3, KES-5"]);
    const cleared = setTaskField(set.out, cfg, "after", "none", ctx);
    expect(cleared.out).toContain("after:\n---");
    expect(cleared.changes).toEqual(["after: KES-3, KES-5 → (empty)"]);
    // Alanı olmayan işi boşaltmak dosyayı değiştirmez.
    expect(setTaskField(task, cfg, "after", "none", ctx).out).toBe(task);
  });

  test("var olmayan iş, işin kendisi ve numara olmayan değer fırlatır", () => {
    expect(() => setTaskField(task, cfg, "after", "KES-3,KES-404", ctx)).toThrow("KES-404 does not exist");
    expect(() => setTaskField(task, cfg, "after", "KES-9", ctx)).toThrow("KES-9 cannot come after itself");
    expect(() => setTaskField(task, cfg, "after", "sonra", ctx)).toThrow('"sonra" is not a task number (expected KES-N)');
  });
});

describe("addComment", () => {
  test("bölüm yoksa oluşturur, varsa sona ekler; gövde değişmez", () => {
    const first = addComment(task, "İlk yorum");
    expect(first.out.startsWith(task)).toBe(true);
    expect(first.out).toContain(`\n## Comments\n\n### ${first.at}\n\nİlk yorum\n`);
    const second = addComment(first.out, "İkinci");
    const parts = splitDoc(second.out, { leadBlock: false });
    expect(parts.comments.map((c) => c.body)).toEqual(["İlk yorum", "İkinci"]);
    expect(parts.body).toBe(splitDoc(task, { leadBlock: false }).body);
  });

  test("var olan Türkçe başlık korunur", () => {
    const old = `${task}\n## Yorumlar\n\n### 2026-10-02 10:00\n\nEski\n`;
    const { out } = addComment(old, "Yeni");
    expect(out).toContain("## Yorumlar\n");
    expect(out).not.toContain("## Comments");
    expect(splitDoc(out, { leadBlock: false }).comments.length).toBe(2);
  });

  test("yorumdaki bölüm başlıkları ve tarih başlığı zararsızlaşır; boş yorum fırlatır", () => {
    const { out } = addComment(task, "## Karar\n\n### 2026-01-01 10:00\n\nmetin");
    const parts = splitDoc(out, { leadBlock: false });
    expect(parts.comments.length).toBe(1);
    expect(parts.comments[0]!.body).toBe("### Karar\n\n#### 2026-01-01 10:00\n\nmetin");
    expect(() => addComment(task, "  \n")).toThrow("the comment is empty");
  });
});

describe("komut satırı", () => {
  const repo = mkdtempSync(join(tmpdir(), "sutlac-write-"));
  afterAll(() => rmSync(repo, { recursive: true, force: true }));
  mkdirSync(join(repo, "docs/tasks"), { recursive: true });
  writeFileSync(join(repo, "docs/config.json"), serializeConfig(cfg));
  const file = join(repo, "docs/tasks/KES-9.md");
  writeFileSync(file, task);
  const cli = join(import.meta.dir, "cli.ts");
  const run = (args: string[], stdin?: string) => {
    const p = Bun.spawnSync(["bun", cli, ...args], { cwd: repo, stdin: stdin == null ? "ignore" : Buffer.from(stdin) });
    return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() };
  };

  test("set yazar ve ne değiştiğini basar; geçersiz değerde dosya değişmez", () => {
    const ok = run(["set", "KES-9", "status", "in-progress"]);
    expect(ok.code).toBe(0);
    expect(ok.out.trim()).toBe("KES-9  status: todo → in-progress");
    const written = readFileSync(file, "utf8");
    expect(written).toContain("status: in-progress");

    const bad = run(["set", "KES-9", "status", "doing"]);
    expect(bad.code).toBe(1);
    expect(bad.err).toContain("valid: todo, in-progress");
    expect(readFileSync(file, "utf8")).toBe(written);
  });

  test("comment metni standart girdiden okur", () => {
    const r = run(["comment", "KES-9"], "**What changed:** girdiden\n\nikinci paragraf\n");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^KES-9 {2}comment added · \d{4}-\d{2}-\d{2} \d{2}:\d{2}\n$/);
    expect(readFileSync(file, "utf8")).toMatch(/## Comments\n\n### \d{4}-\d{2}-\d{2} \d{2}:\d{2}\n\n\*\*What changed:\*\* girdiden\n\nikinci paragraf\n$/);
  });

  test("olmayan iş için iki komut da hata verir, dosya oluşturmaz", () => {
    const before = readdirSync(join(repo, "docs/tasks"));
    for (const args of [["set", "KES-404", "status", "done"], ["comment", "KES-404", "metin"], ["set", "ABC-9", "status", "done"]]) {
      const r = run(args);
      expect(r.code).toBe(1);
      expect(r.err).toContain("sutlac:");
    }
    expect(readdirSync(join(repo, "docs/tasks"))).toEqual(before);
  });
});
