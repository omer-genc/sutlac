/**
 * `sutlac brief`: oturum başında agent'ın bağlamına giren kısa özet (hooks/session-start.sh basar).
 * Başlanmış işler (ilk durum dışındaki açık durumlar: in-progress, in-test, blocked) tek tek, başlanmamışlar
 * sayı olarak yazılır; çıktı açık iş sayısından bağımsız olarak kısa kalır.
 */
import type { Config } from "./config";
import { developmentQueue, isReady, openRefs, waitingOn } from "./deps";
import type { DocMeta } from "./docs";
import { activeSprint, plannedNums, plannedSprints } from "./sprints";

/** Tek tek yazılan iş sayısının üst sınırı; fazlası sayı olarak anılır. */
export const BRIEF_MAX = 10;
/** Adıyla yazılan planlanan sprint sayısının üst sınırı. */
export const BRIEF_SPRINTS = 3;

export function brief(docs: readonly DocMeta[], cfg: Config): string {
  const sprint = activeSprint(docs);
  const order = new Map(cfg.statuses.map((s, i) => [s.id, i]));
  const closed = new Set(cfg.statuses.filter((s) => s.closed).map((s) => s.id));
  const first = developmentQueue(cfg)?.id ?? "todo";
  const open = docs
    .filter((d) => d.kind === "task" && !closed.has(d.status ?? ""))
    .sort((a, b) => (order.get(a.status ?? "") ?? 99) - (order.get(b.status ?? "") ?? 99) || (a.num ?? 0) - (b.num ?? 0));
  const started = open.filter((d) => d.status !== first && d.status !== "ready-for-test");
  const waiting = open.filter((d) => d.status === first);
  const planned = plannedSprints(cfg, docs);
  const future = plannedNums(docs);
  // Planlanan sprintteki iş, sprinti başlayana kadar "başlanabilir" sayılmaz.
  const isFuture = (d: DocMeta) => d.sprint != null && future.has(d.sprint);
  const later = waiting.filter(isFuture).length;
  const inSprint = sprint ? waiting.filter((d) => d.sprint === sprint.num).length : 0;

  const lines = [
    `Work in this repo is tracked as task files (${cfg.prefix}-N) with sutlac. Active sprint: ${
      sprint ? `${sprint.num}${sprint.title && sprint.title !== `Sprint ${sprint.num}` ? ` ${sprint.title}` : ""}${sprint.end ? `, ends ${sprint.end}` : ""}` : "none"
    }.`,
  ];
  if (planned.length) {
    const name = (s: DocMeta) => {
      const n = open.filter((d) => d.sprint === s.num).length;
      return `${s.num}${s.title !== `Sprint ${s.num}` ? ` ${s.title}` : ""} (${n} open)`;
    };
    const more = planned.length - BRIEF_SPRINTS;
    lines.push(`Planned sprints, in order: ${planned.slice(0, BRIEF_SPRINTS).map(name).join("; ")}${more > 0 ? `; … ${more} more` : ""}. They start only when the user starts them.`);
  }
  if (!open.length) return [...lines, "No open tasks."].join("\n");
  if (started.length) {
    lines.push(`Started (${started.length}):`);
    for (const d of started.slice(0, BRIEF_MAX)) lines.push(`- ${d.ref} [${d.status}] ${d.title}`);
    if (started.length > BRIEF_MAX) lines.push(`- … ${started.length - BRIEF_MAX} more`);
  } else lines.push("Started: none.");
  const refs = openRefs(cfg, docs);
  const tests = open.filter((d) => d.status === "ready-for-test" && !isFuture(d));
  if (tests.length) {
    const available = tests.filter((d) => isReady(cfg, d, refs, "test"));
    lines.push(`Ready for test (${available.length}/${tests.length}): ${available.slice(0, BRIEF_MAX).map((d) => d.ref).join(", ") || "none"}. See bunx sutlac list --ready --stage test.`);
  }
  const blocked = waiting.filter((d) => !isFuture(d) && waitingOn(d, refs).length).length;
  const ready = `${waiting.length - later - blocked} ready to start${blocked ? `, ${blocked} waiting for another task` : ""}`;
  lines.push(`Not started (${first}): ${inSprint} in the sprint, ${later ? `${later} in planned sprints, ` : ""}${waiting.length - inSprint - later} in the backlog; ${ready}. Lists: \`bunx sutlac list\`, \`bunx sutlac list --ready\`.`);
  return lines.join("\n");
}
