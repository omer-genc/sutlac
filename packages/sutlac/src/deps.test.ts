import { describe, expect, test } from "bun:test";
import { DEFAULT_CONFIG } from "./config";
import { findCycles, isReady, openRefs, waitingOn } from "./deps";

const cfg = DEFAULT_CONFIG;
const t = (n: number, status: string, after: number[] = []) => ({ kind: "task" as const, ref: `KES-${n}`, status, after: after.map((a) => `KES-${a}`) });

describe("waitingOn ve isReady", () => {
  const docs = [t(1, "done"), t(2, "in-progress"), t(3, "todo", [1]), t(4, "todo", [1, 2]), t(5, "todo", [404]), t(6, "in-progress", []), t(7, "todo", [7])];
  const open = openRefs(cfg, docs);

  test("yalnız hâlâ açık olan beklenen işler sayılır; var olmayan ve kendisi bekletmez", () => {
    expect(waitingOn(docs[2]!, open)).toEqual([]);
    expect(waitingOn(docs[3]!, open)).toEqual(["KES-2"]);
    expect(waitingOn(docs[4]!, open)).toEqual([]);
    expect(waitingOn(docs[6]!, open)).toEqual([]);
  });

  test("başlanabilir: başlanmamış ve beklediği açık iş yok", () => {
    expect(docs.filter((d) => isReady(cfg, d, open)).map((d) => d.ref)).toEqual(["KES-3", "KES-5", "KES-7"]);
  });

  test("beklenen iş kapanınca bekleyen iş başka değişiklik olmadan başlanabilir olur", () => {
    const after = docs.map((d) => (d.ref === "KES-2" ? { ...d, status: "done" } : d));
    expect(isReady(cfg, after[3]!, openRefs(cfg, after))).toBe(true);
  });
});

test("döngüler bir kez, en küçük numaradan başlayarak bulunur", () => {
  expect(findCycles([t(1, "todo", [2]), t(2, "todo", [3]), t(3, "todo", [1]), t(4, "todo", [1]), t(5, "todo", [6]), t(6, "done", [5]), t(7, "todo", [7, 404])])).toEqual([
    ["KES-1", "KES-2", "KES-3", "KES-1"],
    ["KES-5", "KES-6", "KES-5"],
  ]);
  expect(findCycles([t(1, "todo"), t(2, "todo", [1]), t(3, "todo", [1, 2])])).toEqual([]);
});
