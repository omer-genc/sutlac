import { expect, test } from "bun:test";
import { BRIEF_MAX, brief } from "./brief";
import { DEFAULT_CONFIG } from "./config";
import type { DocMeta } from "./docs";

const cfg = { ...DEFAULT_CONFIG, prefix: "KES" };
const meta = (over: Partial<DocMeta>): DocMeta => ({
  path: "", kind: "task", title: "", num: null, ref: null, status: null, tags: [], priority: null, sprint: null, after: [],
  created: null, closed: null, source: null, start: null, end: null, carried: [], todos: { done: 0, total: 0 },
  comments: 0, updated: 0, fields: {}, ...over,
});
const task = (num: number, status: string, title: string, sprint: number | null = null) => meta({ num, ref: `KES-${num}`, status, title, sprint });
const sprint3 = meta({ kind: "sprint", num: 3, title: "Payment flow", end: "2026-01-29" });

test("aktif sprint, başlanmış işler ve başlanmamışların sayısı yazılır; kapalı iş görünmez", () => {
  const out = brief(
    [sprint3, task(1, "in-test", "Mobil sözleşme", 3), task(2, "todo", "Bildirim"), task(3, "in-progress", "Sipariş durumu", 3), task(4, "todo", "Kart", 3), task(5, "done", "Bitti", 3), task(6, "blocked", "Önbellek")],
    cfg,
  );
  expect(out.split("\n")).toEqual([
    "Work in this repo is tracked as task files (KES-N) with sutlac. Active sprint: 3 Payment flow, ends 2026-01-29.",
    "Started (3):",
    "- KES-3 [in-progress] Sipariş durumu",
    "- KES-1 [in-test] Mobil sözleşme",
    "- KES-6 [blocked] Önbellek",
    "Not started (todo): 1 in the sprint, 1 in the backlog; 2 ready to start. Lists: `bunx sutlac list`, `bunx sutlac list --ready`.",
  ]);
});

test("açık iş yoksa tek satırla söyler; sprint yoksa none", () => {
  expect(brief([task(5, "done", "Bitti")], cfg).split("\n")).toEqual([
    "Work in this repo is tracked as task files (KES-N) with sutlac. Active sprint: none.",
    "No open tasks.",
  ]);
  expect(brief([task(2, "todo", "Bildirim")], cfg)).toContain("Started: none.\nNot started (todo): 0 in the sprint, 1 in the backlog; 1 ready to start.");
});

test("beklediği iş açık olan başlanmamış iş ayrıca sayılır; beklenen kapanınca başlanabilir olur", () => {
  const waits = { ...task(2, "todo", "Bildirim"), after: ["KES-3"] };
  expect(brief([task(3, "in-progress", "Sipariş"), waits, task(4, "todo", "Kart")], cfg)).toContain("0 in the sprint, 2 in the backlog; 1 ready to start, 1 waiting for another task.");
  expect(brief([task(3, "done", "Sipariş"), waits, task(4, "todo", "Kart")], cfg)).toContain("2 in the backlog; 2 ready to start.");
});

test("çok açık işte çıktı kısa kalır", () => {
  const many = [...Array(40)].map((_, i) => task(i + 1, i < 25 ? "in-progress" : "todo", `İş ${i + 1}`));
  const lines = brief(many, cfg).split("\n");
  expect(lines.length).toBe(BRIEF_MAX + 4);
  expect(lines.length).toBeLessThanOrEqual(15);
  expect(lines).toContain("- … 15 more");
});

test("planlanan sprintler sırayla yazılır; işleri başlanabilir sayılmaz, aktif sprint sayılmazlar", () => {
  const later = (num: number, over: Partial<DocMeta> = {}) => meta({ kind: "sprint", num, title: `Sprint ${num}`, status: "planned", ...over });
  const out = brief([later(4, { title: "Canlı", after: ["5"] }), later(5), sprint3, task(1, "todo", "A", 3), task(2, "todo", "B", 4), task(6, "todo", "C"), task(7, "ready-for-test", "D", 4)], cfg);
  expect(out).toContain("Active sprint: 3 Payment flow");
  expect(out).toContain("Planned sprints, in order: 5 (0 open); 4 Canlı (2 open). They start only when the user starts them.");
  expect(out).toContain("Not started (todo): 1 in the sprint, 1 in planned sprints, 1 in the backlog; 2 ready to start.");
  expect(out).not.toContain("Ready for test");
  expect(brief([later(1), later(2), later(3), later(4), later(5)], cfg)).toContain("; … 2 more.");
});
