import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_CONFIG, serializeConfig } from "./config";
import { checkFormat } from "./format";

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const cfg = { ...DEFAULT_CONFIG, prefix: "KES", tags: [{ id: "api", label: "API", color: "blue" as const }] };
const body = "## Context\nMetin.\n\n## Acceptance\n1. Bir iddia.\n";
const task = (id: string, fm: Record<string, string>, rest = body) =>
  `---\nid: ${id}\ntitle: Örnek\n${Object.entries({ status: "todo", tags: "[]", priority: "normal", sprint: "", created: "2026-10-01", closed: "", ...fm })
    .map(([k, v]) => (v ? `${k}: ${v}` : `${k}:`))
    .join("\n")}\n---\n\n${rest}`;
const sprint = (closed: string) => `---\nstart: 2026-10-01\nend: 2026-10-15\nclosed:${closed ? ` ${closed}` : ""}\n---\n\n## Goal\n`;

function repoWith(files: Record<string, string>) {
  const repo = mkdtempSync(join(tmpdir(), "sutlac-format-"));
  dirs.push(repo);
  for (const [rel, text] of Object.entries({ "docs/config.json": serializeConfig(cfg), ...files })) {
    mkdirSync(join(repo, rel, ".."), { recursive: true });
    writeFileSync(join(repo, rel), text);
  }
  return checkFormat(repo, "docs").problems.map((p) => `${p.file.replace("docs/", "")}:${p.line} ${p.message}`);
}

test("düzgün işler ve tek açık sprint bulgu üretmez", () => {
  expect(
    repoWith({
      "docs/sprints/sprint-1.md": sprint("2026-10-15"),
      "docs/sprints/sprint-2.md": sprint(""),
      "docs/tasks/KES-1.md": task("KES-1", { status: "done", closed: "2026-10-10", sprint: "1", tags: "[api]" }),
      "docs/tasks/KES-2.md": task("KES-2", { status: "in-progress", sprint: "2" }),
      "docs/tasks/KES-3.md": task("KES-3", {}, "## Context\nHenüz Acceptance yok; todo'da sorun değil.\n"),
      "docs/tasks/README.md": "# Tasks\n\n## Comments\n\n## Queries\n",
    }),
  ).toEqual([]);
});

test("yapılandırmada olmayan status, priority ve tag satırıyla ve geçerli değerlerle yazılır", () => {
  expect(repoWith({ "docs/tasks/KES-1.md": task("KES-1", { status: "doing", priority: "urgent", tags: "[api, mobil]" }) })).toEqual([
    'tasks/KES-1.md:4 status "doing" is not in config.json (valid: todo, in-progress, ready-for-test, in-test, blocked, done, cancelled)',
    'tasks/KES-1.md:6 priority "urgent" is not in config.json (valid: high, normal, low)',
    'tasks/KES-1.md:5 tag "mobil" is not in config.json (valid: api)',
  ]);
});

test("kapanış tarihi durumla çelişirse bulunur", () => {
  expect(
    repoWith({
      "docs/tasks/KES-1.md": task("KES-1", { status: "done" }),
      "docs/tasks/KES-2.md": task("KES-2", { status: "todo", closed: "2026-10-10" }),
    }),
  ).toEqual([
    'tasks/KES-1.md:9 status "done" counts as closed but the closed date is empty',
    'tasks/KES-2.md:9 status "todo" is open but closed is set (2026-10-10)',
  ]);
});

test("dosya adıyla uyuşmayan ve yinelenen id bulunur", () => {
  expect(repoWith({ "docs/tasks/KES-1.md": task("KES-1", {}), "docs/tasks/KES-2.md": task("KES-1", {}) })).toEqual([
    'tasks/KES-2.md:2 id "KES-1" does not match the file name (KES-2)',
    'tasks/KES-2.md:2 id "KES-1" is also used by docs/tasks/KES-1.md',
  ]);
});

test("in-progress ve in-test işte numaralı Acceptance maddesi aranır; eski Kabul başlığı geçer", () => {
  const empty = "## Context\nMetin.\n\n## Acceptance\n1.\n\n## To-do\n1. bu madde Acceptance değil\n";
  expect(
    repoWith({
      "docs/tasks/KES-1.md": task("KES-1", { status: "in-progress" }, empty),
      "docs/tasks/KES-2.md": task("KES-2", { status: "in-test" }, "## Context\nMetin.\n"),
      "docs/tasks/KES-3.md": task("KES-3", { status: "todo" }, empty),
      "docs/tasks/KES-4.md": task("KES-4", { status: "in-progress" }, "## Bağlam\nMetin.\n\n## Kabul\n1. Eski başlıkla bir iddia.\n"),
    }),
  ).toEqual([
    'tasks/KES-1.md:4 status is "in-progress" but there is no `## Acceptance` section with at least one numbered item',
    'tasks/KES-2.md:4 status is "in-test" but there is no `## Acceptance` section with at least one numbered item',
  ]);
});

test("olmayan sprinti gösteren iş ve birden fazla açık sprint bulunur", () => {
  expect(
    repoWith({
      "docs/sprints/sprint-1.md": sprint(""),
      "docs/sprints/sprint-2.md": sprint(""),
      "docs/tasks/KES-1.md": task("KES-1", { sprint: "7" }),
      "docs/tasks/KES-2.md": task("KES-2", { sprint: "next" }),
    }),
  ).toEqual([
    "sprints/sprint-1.md:4 more than one sprint is active (also sprint-2); only one can be, a future sprint has `status: planned`",
    "sprints/sprint-2.md:4 more than one sprint is active (also sprint-1); only one can be, a future sprint has `status: planned`",
    "tasks/KES-1.md:7 sprint 7 does not exist (sprints/sprint-7.md)",
    'tasks/KES-2.md:7 sprint "next" is not a number',
  ]);
});

test("yorum bölümünden sonra gelen başlık bulunur; kod bloğundaki ve Türkçe başlık sayılmaz", () => {
  const comment = "### 2026-10-02 10:00\n\nYorum.\n";
  expect(
    repoWith({
      "docs/tasks/KES-1.md": task("KES-1", {}, `${body}\n## Comments\n\n${comment}\n## Notes\n- sonradan eklendi\n`),
      "docs/tasks/KES-2.md": task("KES-2", {}, `${body}\n## Yorumlar\n\n${comment}\n\`\`\`md\n## Notes\n\`\`\`\n`),
      "docs/tasks/KES-3.md": task("KES-3", {}, `${body}\n\`\`\`md\n## Comments\n\`\`\`\n\n## Notes\n`),
    }),
  ).toEqual(["tasks/KES-1.md:24 `## Notes` comes after the comments section (line 18); the comments section must be the last one"]);
});

test("after: var olmayan iş, işin kendisi ve döngü bulunur; düzgün sıra ve eski After satırı bulgu üretmez", () => {
  const old = "## Context\nAfter: KES-1\n\nMetin.\n\n## Acceptance\n1. Bir iddia.\n";
  expect(
    repoWith({
      "docs/tasks/KES-1.md": task("KES-1", {}),
      "docs/tasks/KES-2.md": task("KES-2", { after: "[KES-1]" }),
      "docs/tasks/KES-3.md": task("KES-3", {}, old),
      "docs/tasks/KES-4.md": task("KES-4", { after: "[KES-404, KES-4]" }),
      "docs/tasks/KES-5.md": task("KES-5", { after: "[KES-6]" }),
      "docs/tasks/KES-6.md": task("KES-6", { after: "KES-5" }),
    }),
  ).toEqual([
    "tasks/KES-4.md:10 after lists KES-404, which does not exist",
    "tasks/KES-4.md:10 after lists the task itself (KES-4)",
    "tasks/KES-5.md:10 after forms a cycle: KES-5 → KES-6 → KES-5",
    "tasks/KES-6.md:10 after forms a cycle: KES-5 → KES-6 → KES-5",
  ]);
});

test("planlanan sprintler tek aktif sprint kuralına takılmaz; durum, öncelik ve sıra denetlenir", () => {
  const planned = (extra: string) => `---\nname: Plan\nstatus: planned\n${extra}start:\nend:\nclosed:\n---\n\n## Goal\n`;
  expect(
    repoWith({
      "docs/sprints/sprint-1.md": sprint(""),
      "docs/sprints/sprint-2.md": planned("priority: high\nafter: [1]\n"),
      "docs/sprints/sprint-3.md": planned("after: [1, 2]\n"),
      "docs/tasks/KES-1.md": task("KES-1", { sprint: "3" }),
    }),
  ).toEqual([]);
  expect(
    repoWith({
      "docs/sprints/sprint-1.md": "---\nstatus: planed\nclosed:\n---\n",
      "docs/sprints/sprint-2.md": "---\nstatus: closed\nclosed:\n---\n",
      "docs/sprints/sprint-3.md": "---\nstatus: planned\nclosed: 2026-10-10\n---\n",
      "docs/sprints/sprint-4.md": planned("priority: urgent\nafter: [4, 9, x]\n"),
      "docs/sprints/sprint-5.md": planned("after: [6]\n"),
      "docs/sprints/sprint-6.md": planned("after: 5\n"),
      // Eski kapanmış sprintteki tanınmayan durum sorun sayılmaz.
      "docs/sprints/sprint-7.md": "---\nstatus: bitti\nclosed: 2026-10-10\n---\n",
    }),
  ).toEqual([
    'sprints/sprint-1.md:2 sprint status "planed" is not valid (valid: planned, active, closed)',
    "sprints/sprint-2.md:2 the sprint is closed but the closed date is empty",
    'sprints/sprint-3.md:2 sprint status is "planned" but closed is set (2026-10-10)',
    'sprints/sprint-4.md:4 priority "urgent" is not in config.json (valid: high, normal, low)',
    "sprints/sprint-4.md:5 after lists the sprint itself (4)",
    "sprints/sprint-4.md:5 after lists sprint 9, which does not exist",
    'sprints/sprint-4.md:5 after lists "x", which is not a sprint number',
    "sprints/sprint-5.md:4 after forms a cycle: 5 → 6 → 5",
    "sprints/sprint-6.md:4 after forms a cycle: 5 → 6 → 5",
  ]);
});
