import type { Config } from "../config";
import type { DocMeta } from "../docs";
import { docLabel, isOpen, priorityRank } from "./display";
import type { ViewState } from "./url";

/** Açık sprint yokken kapanan sprintsiz iş, kapanış gününden sonra bu kadar gün Board'da kalır. */
export const BOARD_DAYS = 7;

const NO_SPRINTS: ReadonlySet<number> = new Set();

export const todayISO = () => new Date().toLocaleDateString("sv-SE");

const daysSince = (date: string, today: string) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date.slice(0, 10)}T00:00:00Z`)) / 86_400_000);

/**
 * İşin yeri (inci-doc kuralının dosya karşılığı):
 *   board    aktif sprintte (her durumda); açık sprint yokken: sprintsiz kapanmış ve kapanışının
 *            üstünden en çok BOARD_DAYS gün geçmiş
 *   planned  planlanan bir sprintte (her durumda); sprinti başlayınca Board'a geçer
 *   backlog  açık, ne aktif ne de planlanan bir sprintte
 *   archive  kapalı ve sprinti yok ya da sprinti kapanmış
 * Sprint isteğe bağlıdır: açık sprint yokken Board, backlog'daki ve planlanan
 * sprintlerdeki açık işleri de gösterir (bkz. onBoard).
 */
export function placeOf(cfg: Config, d: DocMeta, active: DocMeta | null, today = todayISO(), planned: ReadonlySet<number> = NO_SPRINTS): "board" | "planned" | "backlog" | "archive" {
  if (d.sprint != null && planned.has(d.sprint)) return "planned";
  if (active) return d.sprint === active.num ? "board" : isOpen(cfg, d) ? "backlog" : "archive";
  if (isOpen(cfg, d)) return "backlog";
  if (d.sprint == null && d.closed) {
    const days = daysSince(d.closed, today);
    if (days >= 0 && days <= BOARD_DAYS) return "board";
  }
  return "archive";
}

/** Board'da görünür mü: aktif sprint varsa onun işleri; yoksa bütün açık işler ve yeni kapanmış sprintsiz işler. */
export function onBoard(cfg: Config, d: DocMeta, active: DocMeta | null, today = todayISO(), planned: ReadonlySet<number> = NO_SPRINTS): boolean {
  const place = placeOf(cfg, d, active, today, planned);
  return active ? place === "board" : place === "planned" ? isOpen(cfg, d) : place !== "archive";
}

/**
 * İş süzgeçlere uyuyor mu (etiket, öncelik, özel alanlar, arama; Tüm işler'de durum).
 * `skip`, bir süzgecin kendi seçeneklerindeki sayıları hesaplarken o süzgeci yok saymak için.
 */
export function matchesTask(cfg: Config, st: ViewState, d: DocMeta, skip?: string): boolean {
  if (d.kind !== "task") return false;
  if (st.page === "tasks" && skip !== "status") {
    if (st.status === "open" && !isOpen(cfg, d)) return false;
    if (st.status !== "open" && st.status !== "all" && d.status !== st.status) return false;
  }
  if (skip !== "tags" && st.tags.length && !st.tags.some((p) => d.tags.includes(p))) return false;
  if (skip !== "priority" && st.priorities.length && !st.priorities.includes(d.priority ?? "")) return false;
  for (const f of cfg.fields) {
    const want = st.fx[f.key];
    if (f.type !== "select" || !want?.length || skip === `f:${f.key}`) continue;
    const have = d.fields[f.key] || "-";
    if (!want.includes(have)) return false;
  }
  return matchesQuery(st.q, d);
}

/** Aramada büyük/küçük harf ve aksan fark etmez: "İstanbul", "istanbul" ve "ISTANBUL" aynıdır; "o" "ö"yü de bulur. */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i");

export function matchesQuery(q: string, d: DocMeta): boolean {
  if (!q) return true;
  const hay = fold(`${docLabel(d)} ${d.title} ${d.source ?? ""} ${d.path}`);
  return fold(q)
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

export function sortTasks(cfg: Config, sort: ViewState["sort"], list: DocMeta[]): DocMeta[] {
  const by = {
    "num-desc": (a: DocMeta, b: DocMeta) => (b.num ?? -1) - (a.num ?? -1),
    "num-asc": (a: DocMeta, b: DocMeta) => (a.num ?? 1e9) - (b.num ?? 1e9),
    priority: (a: DocMeta, b: DocMeta) => priorityRank(cfg, a.priority) - priorityRank(cfg, b.priority) || (b.num ?? 0) - (a.num ?? 0),
    updated: (a: DocMeta, b: DocMeta) => b.updated - a.updated,
  }[sort];
  return [...list].sort(by);
}
