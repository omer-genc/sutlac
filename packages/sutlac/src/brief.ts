/**
 * `sutlac brief`: oturum başında agent'ın bağlamına giren kısa özet (hooks/session-start.sh basar).
 * Başlanmış işler (ilk durum dışındaki açık durumlar: in-progress, in-test, blocked) tek tek, başlanmamışlar
 * sayı olarak yazılır; çıktı açık iş sayısından bağımsız olarak kısa kalır.
 */
import type { Config } from "./config";
import { developmentQueue, isReady, openRefs, waitingOn } from "./deps";
import type { DocMeta } from "./docs";

/** Tek tek yazılan iş sayısının üst sınırı; fazlası sayı olarak anılır. */
export const BRIEF_MAX = 10;

export function brief(docs: readonly DocMeta[], cfg: Config): string {
  const sprint = docs.find((d) => d.kind === "sprint" && !d.closed);
  const order = new Map(cfg.statuses.map((s, i) => [s.id, i]));
  const closed = new Set(cfg.statuses.filter((s) => s.closed).map((s) => s.id));
  const first = developmentQueue(cfg)?.id ?? "todo";
  const open = docs
    .filter((d) => d.kind === "task" && !closed.has(d.status ?? ""))
    .sort((a, b) => (order.get(a.status ?? "") ?? 99) - (order.get(b.status ?? "") ?? 99) || (a.num ?? 0) - (b.num ?? 0));
  const started = open.filter((d) => d.status !== first && d.status !== "ready-for-test");
  const waiting = open.filter((d) => d.status === first);
  const inSprint = sprint ? waiting.filter((d) => d.sprint === sprint.num).length : 0;

  const lines = [
    `Work in this repo is tracked as task files (${cfg.prefix}-N) with sutlac. Active sprint: ${
      sprint ? `${sprint.num}${sprint.title && sprint.title !== `Sprint ${sprint.num}` ? ` ${sprint.title}` : ""}${sprint.end ? `, ends ${sprint.end}` : ""}` : "none"
    }.`,
  ];
  if (!open.length) return [...lines, "No open tasks."].join("\n");
  if (started.length) {
    lines.push(`Started (${started.length}):`);
    for (const d of started.slice(0, BRIEF_MAX)) lines.push(`- ${d.ref} [${d.status}] ${d.title}`);
    if (started.length > BRIEF_MAX) lines.push(`- … ${started.length - BRIEF_MAX} more`);
  } else lines.push("Started: none.");
  const refs = openRefs(cfg, docs);
  const tests = open.filter((d) => d.status === "ready-for-test");
  if (tests.length) {
    const available = tests.filter((d) => isReady(cfg, d, refs, "test"));
    lines.push(`Ready for test (${available.length}/${tests.length}): ${available.slice(0, BRIEF_MAX).map((d) => d.ref).join(", ") || "none"}. See bunx sutlac list --ready --stage test.`);
  }
  const blocked = waiting.filter((d) => waitingOn(d, refs).length).length;
  const ready = `${waiting.length - blocked} ready to start${blocked ? `, ${blocked} waiting for another task` : ""}`;
  lines.push(`Not started (${first}): ${inSprint} in the sprint, ${waiting.length - inSprint} in the backlog; ${ready}. Lists: \`bunx sutlac list\`, \`bunx sutlac list --ready\`.`);
  return lines.join("\n");
}
