/**
 * Sprint durumu ve sırası; sunucu, CLI ve arayüz aynı kuralı buradan okur.
 *   planned  gelecek sprint: `status: planned`. Sayısı sınırsızdır, kendiliğinden başlamaz.
 *   active   yürüyen sprint: en fazla bir tane.
 *   closed   kapanmış sprint: `closed` tarihi dolu.
 * `status` alanı olmayan eski dosyalar okunmaya devam eder: `closed` boşsa aktif, doluysa kapalıdır.
 */
import { type Config, priorityRank } from "./config";
import type { DocMeta } from "./docs";

export const SPRINT_STATES = ["planned", "active", "closed"] as const;
export type SprintState = (typeof SPRINT_STATES)[number];

type Sprint = Pick<DocMeta, "kind" | "num" | "status" | "closed" | "after" | "priority">;

export function sprintState(s: { status?: string | null; closed?: string | null }): SprintState {
  if (s.closed || s.status === "closed") return "closed";
  return s.status === "planned" ? "planned" : "active";
}

const inState = <T extends Sprint>(docs: readonly T[], state: SprintState) => docs.filter((d) => d.kind === "sprint" && sprintState(d) === state);

/** Aktif sprint; elle yazılmış birden fazla varsa en büyük numaralısı (`sutlac check` ayrıca söyler). */
export const activeSprint = <T extends Sprint>(docs: readonly T[]): T | null => inState(docs, "active").sort((a, b) => (b.num ?? 0) - (a.num ?? 0))[0] ?? null;

/** Planlanan sprintlerin numaraları. */
export const plannedNums = (docs: readonly Sprint[]): Set<number> => new Set(inState(docs, "planned").map((s) => s.num ?? 0));

/** `after`taki sprintlerden henüz kapanmamış olanlar; sprint bunlardan sonra başlamalıdır. */
export const unfinishedBefore = <T extends Sprint>(s: Pick<Sprint, "after" | "num">, docs: readonly T[]): T[] =>
  docs.filter((d) => d.kind === "sprint" && d.num !== s.num && sprintState(d) !== "closed" && s.after.includes(String(d.num)));

/** Planlanan sprintler başlama sırasıyla: önce beklenen sprint, sonra öncelik, sonra numara. */
export function plannedSprints<T extends Sprint>(cfg: Config, docs: readonly T[]): T[] {
  const left = inState(docs, "planned").sort((a, b) => priorityRank(cfg, a.priority) - priorityRank(cfg, b.priority) || (a.num ?? 0) - (b.num ?? 0));
  const out: T[] = [];
  while (left.length) {
    // Döngü varsa (hepsi birbirini bekliyorsa) sıradaki ilk sprint alınır.
    const i = Math.max(0, left.findIndex((s) => !unfinishedBefore(s, left).length));
    out.push(...left.splice(i, 1));
  }
  return out;
}

/** `num` sprinti, doğrudan ya da dolaylı olarak `other`dan sonra mı geliyor. */
export function comesAfter(docs: readonly Sprint[], num: number, other: number, seen = new Set<number>()): boolean {
  if (seen.has(num)) return false;
  seen.add(num);
  const after = docs.find((d) => d.kind === "sprint" && d.num === num)?.after ?? [];
  return after.some((n) => Number(n) === other || comesAfter(docs, Number(n), other, seen));
}
