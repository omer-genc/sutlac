/**
 * `sutlac check`in biçim denetimi: iş ve sprint dosyaları `config.json`'la ve birbirleriyle tutarlı mı.
 * Agent bu dosyaları elle düzenler; yanlış yazılmış bir durum değeri işi panodan düşürür, `## Comments`'tan
 * sonra eklenen bir bölüm yorumları gövdeye katar. Arayüz bunları sessizce hoş görür; bu denetim söyler.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { splitDoc } from "./body";
import { type Config, DEFAULT_CONFIG, normalizeConfig } from "./config";
import { findCycles } from "./deps";
import { parseFrontmatter } from "./docs";
import { SPRINT_STATES, sprintState } from "./sprints";

export type Problem = { file: string; line: number; message: string };

/** Acceptance'ı olmadan bu durumlara geçen iş kapanışta kanıt gösterecek bir şey bulamaz. */
const NEEDS_ACCEPTANCE = new Set(["in-progress", "ready-for-test", "in-test", "review"]);
const ACCEPTANCE_RE = /^## (?:Acceptance|Kabul)\s*$/;
const COMMENTS_RE = /^## (?:Comments|Yorumlar)\s*$/;

/** Frontmatter'daki `key:` satırının numarası (1'den); yoksa 1. */
function lineOf(src: string, key: string): number {
  const lines = src.split(/\r?\n/);
  if (lines[0] !== "---") return 1;
  for (let i = 1; i < lines.length && lines[i] !== "---"; i++) if (lines[i]!.startsWith(`${key}:`)) return i + 1;
  return 1;
}

/** Kod bloğu dışındaki satırlar, numaralarıyla. */
function plainLines(src: string): { text: string; line: number }[] {
  const out: { text: string; line: number }[] = [];
  let fence: string | null = null;
  src.split(/\r?\n/).forEach((text, i) => {
    const f = text.match(/^\s*(```+|~~~+)/)?.[1];
    if (f && (!fence || f.startsWith(fence))) fence = fence ? null : f;
    else if (!fence) out.push({ text, line: i + 1 });
  });
  return out;
}

/** `## Acceptance` bölümünde metni olan en az bir numaralı madde var mı. */
function hasAcceptance(body: string): boolean {
  let inside = false;
  for (const { text } of plainLines(body)) {
    if (/^## /.test(text)) inside = ACCEPTANCE_RE.test(text);
    else if (inside && /^\s*\d+[.)]\s+\S/.test(text)) return true;
  }
  return false;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(", ") : (v ?? "")).trim();
const valid = (ids: string[]) => (ids.length ? ids.join(", ") : "none defined");

export function checkTask(file: string, src: string, ref: string, cfg: Config, sprints: ReadonlySet<number>, tasks: ReadonlySet<string> = new Set()): Problem[] {
  const problems: Problem[] = [];
  const add = (key: string, message: string) => problems.push({ file, line: lineOf(src, key), message });
  const { fields } = parseFrontmatter(src);
  if (!src.startsWith("---")) return [{ file, line: 1, message: "no frontmatter (the file must start with `---`)" }];

  const id = one(fields.id);
  if (id && id !== ref) add("id", `id "${id}" does not match the file name (${ref})`);

  const statusIds = cfg.statuses.map((s) => s.id);
  const status = one(fields.status);
  if (!status) add("status", `status is empty (valid: ${valid(statusIds)})`);
  else if (!statusIds.includes(status)) add("status", `status "${status}" is not in config.json (valid: ${valid(statusIds)})`);

  const priorityIds = cfg.priorities.map((p) => p.id);
  const priority = one(fields.priority);
  if (priority && !priorityIds.includes(priority)) add("priority", `priority "${priority}" is not in config.json (valid: ${valid(priorityIds)})`);

  const tagIds = cfg.tags.map((t) => t.id);
  const tags = Array.isArray(fields.tags) ? fields.tags : one(fields.tags) ? [one(fields.tags)] : [];
  for (const t of tags) if (!tagIds.includes(t)) add("tags", `tag "${t}" is not in config.json (valid: ${valid(tagIds)})`);

  const known = cfg.statuses.find((s) => s.id === status);
  const closed = one(fields.closed);
  if (known?.closed && !closed) add("closed", `status "${status}" counts as closed but the closed date is empty`);
  if (known && !known.closed && closed) add("closed", `status "${status}" is open but closed is set (${closed})`);

  const sprint = one(fields.sprint);
  if (sprint && !/^\d+$/.test(sprint)) add("sprint", `sprint "${sprint}" is not a number`);
  else if (sprint && !sprints.has(Number(sprint))) add("sprint", `sprint ${sprint} does not exist (sprints/sprint-${sprint}.md)`);

  const after = Array.isArray(fields.after) ? fields.after : one(fields.after) ? [one(fields.after)] : [];
  for (const r of after) {
    if (r === ref) add("after", `after lists the task itself (${ref})`);
    else if (!tasks.has(r)) add("after", `after lists ${r}, which does not exist`);
  }

  const parts = splitDoc(src, { leadBlock: false });
  if (NEEDS_ACCEPTANCE.has(status) && !hasAcceptance(parts.body)) {
    add("status", `status is "${status}" but there is no \`## Acceptance\` section with at least one numbered item`);
  }

  // Yorum bölümü son `## ` bölümü değilse yorum sayılmaz: sonradan eklenen başlık yorumları gövdeye katar.
  let comments = 0;
  for (const { text, line } of plainLines(src)) {
    if (COMMENTS_RE.test(text)) comments = line;
    else if (comments && /^## /.test(text)) {
      problems.push({ file, line, message: `\`${text.trim()}\` comes after the comments section (line ${comments}); the comments section must be the last one` });
      break;
    }
  }
  return problems;
}

/** Birbirini bekleyen işler (ya da sprintler) hiçbir zaman başlanabilir olmaz; döngüdeki her dosyaya yazılır. */
function addCycles(problems: Problem[], graph: { ref: string; after: string[]; file: string; line: number }[]) {
  for (const cycle of findCycles(graph)) {
    for (const ref of cycle.slice(0, -1)) {
      const g = graph.find((x) => x.ref === ref)!;
      problems.push({ file: g.file, line: g.line, message: `after forms a cycle: ${cycle.join(" → ")}` });
    }
  }
}

const listOf = (v: string | string[] | undefined) => (Array.isArray(v) ? v : one(v) ? [one(v)] : []);

/** Sprint dosyası: durum, kapanış tarihi, öncelik ve `after`. `status` isteğe bağlıdır (eski dosyalarda yoktur). */
export function checkSprint(file: string, src: string, num: number, cfg: Config, sprints: ReadonlySet<number>): Problem[] {
  const problems: Problem[] = [];
  const add = (key: string, message: string) => problems.push({ file, line: lineOf(src, key), message });
  const { fields } = parseFrontmatter(src);
  const status = one(fields.status);
  const closed = one(fields.closed);
  const known = (SPRINT_STATES as readonly string[]).includes(status);
  // Kapanmış sprintteki tanınmayan durum zararsızdır; açık sprintte yazım hatası sprinti aktif yapar.
  if (status && !known && !closed) add("status", `sprint status "${status}" is not valid (valid: ${SPRINT_STATES.join(", ")})`);
  if (status === "closed" && !closed) add("status", "the sprint is closed but the closed date is empty");
  if (known && status !== "closed" && closed) add("status", `sprint status is "${status}" but closed is set (${closed})`);
  const priorityIds = cfg.priorities.map((p) => p.id);
  const priority = one(fields.priority);
  if (priority && !closed && !priorityIds.includes(priority)) add("priority", `priority "${priority}" is not in config.json (valid: ${valid(priorityIds)})`);
  for (const n of listOf(fields.after)) {
    if (!/^\d+$/.test(n)) add("after", `after lists "${n}", which is not a sprint number`);
    else if (Number(n) === num) add("after", `after lists the sprint itself (${num})`);
    else if (!sprints.has(Number(n))) add("after", `after lists sprint ${n}, which does not exist`);
  }
  return problems;
}

/** `docsRel`: docs klasörünün repo köküne göre yolu. İş ve sprint dosyalarının sayısını da döner. */
export function checkFormat(repo: string, docsRel: string): { problems: Problem[]; count: number } {
  const dir = join(repo, docsRel);
  const configFile = join(dir, "config.json");
  const cfg = existsSync(configFile) ? normalizeConfig(JSON.parse(readFileSync(configFile, "utf8"))) : DEFAULT_CONFIG;
  const names = (sub: string, re: RegExp) =>
    existsSync(join(dir, sub))
      ? readdirSync(join(dir, sub))
          .map((f) => ({ f, n: Number(f.match(re)?.[1] ?? Number.NaN) }))
          .filter((x) => !Number.isNaN(x.n))
          .sort((a, b) => a.n - b.n)
      : [];
  const problems: Problem[] = [];

  const sprintFiles = names("sprints", /^sprint-(\d+)\.md$/);
  const sprints = new Set(sprintFiles.map((s) => s.n));
  const order: { ref: string; after: string[]; file: string; line: number }[] = [];
  const open: { file: string; line: number; n: number }[] = [];
  for (const { f, n } of sprintFiles) {
    const src = readFileSync(join(dir, "sprints", f), "utf8");
    const file = `${docsRel}/sprints/${f}`;
    const { fields } = parseFrontmatter(src);
    problems.push(...checkSprint(file, src, n, cfg, sprints));
    order.push({ ref: String(n), after: listOf(fields.after), file, line: lineOf(src, "after") });
    if (sprintState({ status: one(fields.status), closed: one(fields.closed) }) === "active") open.push({ file, line: lineOf(src, fields.status ? "status" : "closed"), n });
  }
  addCycles(problems, order);
  if (open.length > 1) {
    for (const s of open) {
      const others = open.filter((o) => o !== s).map((o) => `sprint-${o.n}`).join(", ");
      problems.push({ file: s.file, line: s.line, message: `more than one sprint is active (also ${others}); only one can be, a future sprint has \`status: planned\`` });
    }
  }

  const taskFiles = names("tasks", new RegExp(`^${cfg.prefix}-(\\d+)\\.md$`));
  const owners = new Map<string, string>();
  const taskRefs = new Set(taskFiles.map(({ f }) => f.replace(/\.md$/, "")));
  const graph: { ref: string; after: string[]; file: string; line: number }[] = [];
  for (const { f } of taskFiles) {
    const file = `${docsRel}/tasks/${f}`;
    const src = readFileSync(join(dir, "tasks", f), "utf8");
    const ref = f.replace(/\.md$/, "");
    const found = checkTask(file, src, ref, cfg, sprints, taskRefs);
    graph.push({ ref, after: listOf(parseFrontmatter(src).fields.after), file, line: lineOf(src, "after") });
    const id = one(parseFrontmatter(src).fields.id);
    const other = id ? owners.get(id) : undefined;
    if (other) found.push({ file, line: lineOf(src, "id"), message: `id "${id}" is also used by ${other}` });
    else if (id) owners.set(id, file);
    problems.push(...found);
  }
  addCycles(problems, graph);
  return { problems, count: taskFiles.length + sprintFiles.length };
}
