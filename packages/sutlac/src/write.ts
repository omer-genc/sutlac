/**
 * Komut satırından iş dosyasına yazma (`sutlac set`, `sutlac comment`). Arayüzün kullandığı
 * yazma yolunun aynısıdır (`setFields`, `withClosed`, `splitDoc`/`joinDoc`); burada yalnız
 * değerler `config.json`'a göre doğrulanır. Geçersiz değer fırlatır, kaynak değişmez.
 */
import { joinDoc, nowStamp, safeCommentBody, splitDoc } from "./body";
import type { Config } from "./config";
import { parseFrontmatter } from "./docs";
import { type FieldValue, setFields, withClosed } from "./edit";

export const SETTABLE = ["status", "priority", "sprint", "tags", "after"] as const;
export type Settable = (typeof SETTABLE)[number];

const show = (v: string | string[] | undefined) => {
  const s = Array.isArray(v) ? v.join(", ") : (v ?? "");
  return s === "" ? "(empty)" : s;
};
const oneOf = (ids: string[]) => (ids.length ? ids.join(", ") : "(none defined)");

/**
 * Tek alanı yazar. `raw`: `status`/`priority` için id; `sprint` için numara, boş ya da `none` (backlog);
 * `tags` için virgülle ayrılmış id'ler, boş ya da `none` (etiketsiz); `after` için virgülle ayrılmış iş
 * numaraları, boş ya da `none` (bağımlılık yok).
 * `ctx`: dosya sisteminden gelen bilgi; `ref` işin kendi numarasıdır (kendini bekleyemez).
 * `changes`: yazılan her alanın eski ve yeni değeri (durum kapanınca `closed` de buradadır).
 */
export function setTaskField(
  src: string,
  cfg: Config,
  field: string,
  raw: string,
  ctx: { sprintExists?: (n: number) => boolean; taskExists?: (ref: string) => boolean; ref?: string } = {},
): { out: string; changes: string[] } {
  const sprintExists = ctx.sprintExists ?? (() => false);
  if (!(SETTABLE as readonly string[]).includes(field)) {
    throw new Error(`cannot set "${field}"; settable fields: ${SETTABLE.join(", ")}`);
  }
  const value = raw.trim();
  const empty = value === "" || value === "none";
  let next: FieldValue;
  if (field === "status" || field === "priority") {
    const ids = (field === "status" ? cfg.statuses : cfg.priorities).map((o) => o.id);
    if (!ids.includes(value)) throw new Error(`"${value}" is not a valid ${field}; valid: ${oneOf(ids)}`);
    next = value;
  } else if (field === "sprint") {
    if (empty) next = null;
    else {
      if (!/^\d+$/.test(value)) throw new Error(`"${value}" is not a sprint number; give a number, or "none" for the backlog`);
      if (!sprintExists(Number(value))) throw new Error(`sprint ${value} does not exist (sprints/sprint-${value}.md)`);
      next = value;
    }
  } else if (field === "after") {
    const refs = empty ? [] : [...new Set(value.split(",").map((t) => t.trim()).filter(Boolean))];
    const shape = new RegExp(`^${cfg.prefix}-\\d+$`);
    for (const r of refs) {
      if (!shape.test(r)) throw new Error(`"${r}" is not a task number (expected ${cfg.prefix}-N)`);
      if (r === ctx.ref) throw new Error(`${r} cannot come after itself`);
      if (!(ctx.taskExists ?? (() => false))(r)) throw new Error(`${r} does not exist`);
    }
    next = refs.length ? refs : null;
  } else {
    const tags = empty ? [] : value.split(",").map((t) => t.trim()).filter(Boolean);
    const ids = cfg.tags.map((t) => t.id);
    const bad = tags.filter((t) => !ids.includes(t));
    if (bad.length) throw new Error(`${bad.map((t) => `"${t}"`).join(", ")} ${bad.length > 1 ? "are not valid tags" : "is not a valid tag"}; valid: ${oneOf(ids)}`);
    next = tags;
  }

  const before = parseFrontmatter(src).fields;
  const closed = new Set(cfg.statuses.filter((s) => s.closed).map((s) => s.id));
  const current = before.closed;
  const updates = withClosed({ [field]: next }, typeof current === "string" && current ? current : null, closed);
  const out = setFields(src, updates);
  const after = parseFrontmatter(out).fields;
  const changes = Object.keys(updates)
    .filter((k) => show(before[k]) !== show(after[k]))
    .map((k) => `${k}: ${show(before[k])} → ${show(after[k])}`);
  return { out, changes };
}

/** Yorumu dosyanın sonundaki yorum bölümüne o anın başlığıyla ekler; bölüm yoksa oluşturur. */
export function addComment(src: string, text: string): { out: string; at: string } {
  const body = safeCommentBody(text);
  if (!body) throw new Error("the comment is empty");
  const parts = splitDoc(src, { leadBlock: false });
  const at = nowStamp();
  return { out: joinDoc({ ...parts, comments: [...parts.comments, { at, body }] }), at };
}
