/**
 * Sprint dosyalarını değiştiren işlemler: planla, başlat, kapat, alan yaz, iş taşı. Arayüzün uçları
 * (server.ts) ve `sutlac sprint` (cli.ts) aynı kuralları buradan kullanır. Geçersiz istek hiçbir
 * dosyaya yazmadan fırlatır.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { joinDoc, splitDoc } from "./body";
import type { Config } from "./config";
import type { DocMeta, DocStore } from "./docs";
import { type FieldValue, newSprintSource, setFields, today } from "./edit";
import { activeSprint, comesAfter, sprintState, unfinishedBefore } from "./sprints";

const DAY = 86_400_000;
const twoWeeks = () => new Date(Date.now() + 14 * DAY).toLocaleDateString("sv-SE");
const label = (s: DocMeta) => (s.title && s.title !== `Sprint ${s.num}` ? `Sprint ${s.num} (${s.title})` : `Sprint ${s.num}`);
/** Önce bütün dosyaların yeni hali hesaplanır; biri bozuksa hiçbiri yazılmaz. */
function rewrite(store: DocStore, edits: { path: string; edit: (src: string) => string }[]) {
  const out = edits.map(({ path, edit }) => {
    const file = join(store.root, `${path}.md`);
    try {
      return { file, text: edit(readFileSync(file, "utf8")) };
    } catch (e) {
      throw new Error(`${path}.md: ${e instanceof Error ? e.message : e}`);
    }
  });
  for (const { file, text } of out) writeFileSync(file, text);
}

function find(store: DocStore, num: number): DocMeta {
  const s = store.list().find((d) => d.kind === "sprint" && d.num === num);
  if (!s) throw new Error(`sprint ${num} does not exist (sprints/sprint-${num}.md)`);
  return s;
}

export const SPRINT_FIELDS = ["name", "priority", "after", "start", "end"] as const;
export type SprintField = (typeof SPRINT_FIELDS)[number];
export type SprintInput = Partial<Record<SprintField, string>>;

function date(field: string, value: string): string {
  const t = Date.parse(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== value) {
    throw new Error(`"${value}" is not a valid ${field} date (expected YYYY-MM-DD)`);
  }
  return value;
}

/** Alan değerlerini doğrular; boş ya da `none` alanı boşaltır. `num`: var olan sprint (kendini bekleyemez, döngü kuramaz). */
function parse(docs: readonly DocMeta[], cfg: Config, input: SprintInput, num?: number): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (const [field, raw] of Object.entries(input)) {
    if (raw == null) continue;
    if (!(SPRINT_FIELDS as readonly string[]).includes(field)) throw new Error(`cannot set "${field}" of a sprint; settable fields: ${SPRINT_FIELDS.join(", ")}`);
    const value = raw.replace(/[\r\n]+/g, " ").trim();
    if (field === "name") out.name = /^["'[]/.test(value) ? JSON.stringify(value) : value;
    else if (value === "" || value === "none") out[field] = null;
    else if (field === "priority") {
      const ids = cfg.priorities.map((p) => p.id);
      if (!ids.includes(value)) throw new Error(`"${value}" is not a valid priority; valid: ${ids.join(", ") || "(none defined)"}`);
      out.priority = value;
    } else if (field === "after") {
      const nums = [...new Set(value.split(",").map((n) => n.trim()).filter(Boolean))];
      for (const n of nums) {
        if (!/^[1-9]\d*$/.test(n)) throw new Error(`"${n}" is not a sprint number`);
        if (Number(n) === num) throw new Error(`sprint ${n} cannot come after itself`);
        if (!docs.some((d) => d.kind === "sprint" && d.num === Number(n))) throw new Error(`sprint ${n} does not exist (sprints/sprint-${n}.md)`);
        if (num != null && comesAfter(docs, Number(n), num)) throw new Error(`sprint ${n} already comes after sprint ${num}`);
      }
      out.after = nums.length ? nums : null;
    } else out[field] = date(field, value);
  }
  return out;
}

/** Bitiş başlangıçtan önce olamaz; yalnız ikisi de yazılıysa bakılır. */
function checkDates(start: string | null | undefined, end: string | null | undefined) {
  if (start && end && end < start) throw new Error(`the end date (${end}) is before the start date (${start})`);
}

/** Sıradaki numarayla yeni sprint. `planned`: gelecek sprint; değilse bugün başlar ve aktif olur. */
export function createSprint(store: DocStore, cfg: Config, input: SprintInput, planned: boolean): number {
  const docs = store.list();
  const fields = parse(docs, cfg, input);
  if (!planned) {
    const active = activeSprint(docs);
    if (active) throw new Error(`${label(active)} is still active; finish it first.`);
    fields.start = today();
    fields.end ??= twoWeeks();
  }
  checkDates(fields.start as string, fields.end as string);
  const num = Math.max(0, ...docs.filter((d) => d.kind === "sprint").map((s) => s.num ?? 0)) + 1;
  mkdirSync(join(store.root, "sprints"), { recursive: true });
  writeFileSync(join(store.root, "sprints", `sprint-${num}.md`), newSprintSource(planned ? "planned" : "active", fields), { flag: "wx" });
  return num;
}

/** Ad, öncelik, sıra ve tarihler. Kapanmış sprintin yalnız adı değişir; aktif sprint artık sıraya girmez ama alanları yazılabilir. */
export function setSprintFields(store: DocStore, cfg: Config, num: number, input: SprintInput) {
  const docs = store.list();
  const sprint = find(store, num);
  const fields = parse(docs, cfg, input, num);
  if (sprintState(sprint) === "closed" && Object.keys(fields).some((f) => f !== "name")) throw new Error(`${label(sprint)} is closed; only its name can be changed`);
  if ("start" in fields || "end" in fields) {
    checkDates(("start" in fields ? fields.start : sprint.start) as string | null, ("end" in fields ? fields.end : sprint.end) as string | null);
  }
  rewrite(store, [{ path: sprint.path, edit: (src) => setFields(src, fields) }]);
}

/**
 * Planlanan sprinti başlatır: başlangıç bugündür; hedef bitiş verilmediyse dosyadaki kalır, boşsa ya da
 * geçmişse iki hafta sonrası yazılır. Önce bitmesi gereken sprint varken yalnız `force` ile başlar.
 */
export function startSprint(store: DocStore, cfg: Config, num: number, opts: { end?: string; force?: boolean } = {}) {
  const docs = store.list();
  const sprint = find(store, num);
  const state = sprintState(sprint);
  if (state !== "planned") throw new Error(`${label(sprint)} is ${state === "active" ? "already active" : "closed"}`);
  const active = activeSprint(docs);
  if (active) throw new Error(`${label(active)} is still active; finish it first.`);
  const before = unfinishedBefore(sprint, docs);
  if (before.length && !opts.force) throw new Error(`${label(sprint)} comes after ${before.map(label).join(", ")}, which ${before.length > 1 ? "are" : "is"} not finished`);
  const given = parse(docs, cfg, { end: opts.end }).end as string | null | undefined;
  const end = given ?? (sprint.end && sprint.end >= today() ? sprint.end : twoWeeks());
  checkDates(today(), end);
  rewrite(store, [{ path: sprint.path, edit: (src) => setFields(src, { status: "active", start: today(), end }) }]);
}

/** İşlerin gideceği yer: aktif ya da planlanan bir sprint; `null` backlog'dur. */
function target(store: DocStore, num: number | null): DocMeta | null {
  if (num == null) return null;
  const s = find(store, num);
  if (sprintState(s) === "closed") throw new Error(`${label(s)} is closed; tasks can be moved to the active sprint or a planned one`);
  return s;
}

/**
 * Aktif sprinti kapatır. Bitmemiş işler `to` sprintine (planlanan) ya da backlog'a gider ve sprint
 * dosyasına `## Carried over` olarak yazılır; biten işler sprintte kalır (arşiv). Sıradaki sprint başlamaz.
 */
export function finishSprint(store: DocStore, cfg: Config, to: number | null = null): { num: number; path: string; carried: number } {
  const docs = store.list();
  const sprint = activeSprint(docs);
  if (!sprint) throw new Error("No active sprint");
  const next = target(store, to);
  if (next && sprintState(next) !== "planned") throw new Error(`unfinished tasks can be moved to a planned sprint or to the backlog; ${label(next)} is the sprint being finished`);
  const closed = new Set(cfg.statuses.filter((s) => s.closed).map((s) => s.id));
  const open = docs.filter((d) => d.kind === "task" && d.sprint === sprint.num && !closed.has(d.status ?? ""));
  const close = (src: string) => {
    const parts = splitDoc(setFields(src, { status: "closed", closed: today() }), { leadBlock: false });
    const list = open.map((t) => `- ${t.ref} ${t.title}`).join("\n");
    const body = open.length ? `${parts.body.trim()}\n\n## Carried over\n\n${next ? `Moved to Sprint ${next.num}:\n\n` : ""}${list}`.trim() : parts.body;
    return joinDoc({ ...parts, body });
  };
  const sprintField = { sprint: next ? String(next.num) : null };
  rewrite(store, [...open.map((t) => ({ path: t.path, edit: (src: string) => setFields(src, sprintField) })), { path: sprint.path, edit: close }]);
  return { num: sprint.num!, path: sprint.path, carried: open.length };
}

/** İşleri bir sprinte (aktif ya da planlanan) ya da backlog'a taşır; değişen işlerin numaralarını döner. */
export function moveTasks(store: DocStore, cfg: Config, refs: string[], to: number | null): string[] {
  const next = target(store, to);
  const shape = new RegExp(`^${cfg.prefix}-\\d+$`);
  const unique = [...new Set(refs)];
  for (const r of unique) {
    if (!shape.test(r)) throw new Error(`"${r}" is not a task number (expected ${cfg.prefix}-N)`);
    if (!existsSync(join(store.root, "tasks", `${r}.md`))) throw new Error(`${r} does not exist`);
  }
  const value = next ? String(next.num) : null;
  const moved = unique.filter((r) => (store.get(`tasks/${r}`)?.sprint ?? null) !== (next?.num ?? null));
  rewrite(store, moved.map((r) => ({ path: `tasks/${r}`, edit: (src) => setFields(src, { sprint: value }) })));
  return moved;
}
