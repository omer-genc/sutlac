/**
 * İşler arası sıra bağımlılığı: frontmatter'daki `after: [KES-3, KES-5]`, bu iş denenmeden önce bitmesi
 * gereken işlerdir. Bir iş, `after` listesindeki işlerden açık olan kaldıkça bekler; beklenen iş kapalı bir
 * duruma geçince başka hiçbir dosya değişmeden başlanabilir olur. Var olmayan numara bekletmez
 * (`sutlac check` onu ayrıca söyler).
 */
import type { Config } from "./config";
import type { DocMeta } from "./docs";

type Task = Pick<DocMeta, "kind" | "ref" | "status" | "after">;

const closedIds = (cfg: Config) => new Set(cfg.statuses.filter((s) => s.closed).map((s) => s.id));

/** Açık işlerin numaraları. */
export function openRefs(cfg: Config, docs: readonly Task[]): Set<string> {
  const closed = closedIds(cfg);
  return new Set(docs.filter((d) => d.kind === "task" && d.ref && !closed.has(d.status ?? "")).map((d) => d.ref!));
}

/** İşin beklediği, hâlâ açık olan işler (yazıldıkları sırayla). */
export const waitingOn = (d: Pick<DocMeta, "after" | "ref">, open: ReadonlySet<string>): string[] => d.after.filter((r) => r !== d.ref && open.has(r));

export function developmentQueue(cfg: Config) {
  const open = cfg.statuses.filter((s) => !s.closed);
  return open.find((s) => s.id === "todo") ?? open.find((s) => !["in-progress", "in-test", "ready-for-test", "blocked"].includes(s.id));
}

/** Geliştirme veya test bekleyen ve açık bağımlılığı olmayan işler. */
export function isReady(cfg: Config, d: Task, open: ReadonlySet<string>, stage?: "dev" | "test"): boolean {
  if (d.kind !== "task" || !d.status || waitingOn(d, open).length) return false;
  const dev = developmentQueue(cfg);
  const test = cfg.statuses.find((s) => !s.closed && s.id === "ready-for-test");
  return (stage !== "test" && d.status === dev?.id) || (stage !== "dev" && d.status === test?.id);
}

/**
 * Birbirini bekleyen işler: her döngü bir kez, en küçük numaralı işinden başlayarak (`[A, B, A]`).
 * Kapalı işler de sayılır; döngü dosyadaki bir yazım hatasıdır, durumdan bağımsızdır.
 */
export function findCycles(docs: readonly Pick<DocMeta, "ref" | "after">[]): string[][] {
  const after = new Map(docs.filter((d) => d.ref).map((d) => [d.ref!, d.after.filter((r) => r !== d.ref)]));
  const num = (r: string) => Number(r.match(/(\d+)$/)?.[1] ?? 0);
  const cycles = new Map<string, string[]>();
  const done = new Set<string>();
  const walk = (ref: string, path: string[]) => {
    const at = path.indexOf(ref);
    if (at >= 0) {
      const loop = path.slice(at);
      const start = loop.reduce((a, b) => (num(b) < num(a) ? b : a));
      const i = loop.indexOf(start);
      const ordered = [...loop.slice(i), ...loop.slice(0, i)];
      cycles.set([...ordered].sort().join(","), [...ordered, start]);
      return;
    }
    if (done.has(ref)) return;
    for (const next of after.get(ref) ?? []) if (after.has(next)) walk(next, [...path, ref]);
    done.add(ref);
  };
  for (const ref of [...after.keys()].sort((a, b) => num(a) - num(b))) walk(ref, []);
  return [...cycles.values()];
}
