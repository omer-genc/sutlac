import { describe, expect, test } from "bun:test";
import { DEFAULT_CONFIG } from "../config";
import type { DocMeta } from "../docs";
import { BOARD_DAYS, fold, onBoard, placeOf } from "./filter";

test("arama katlaması Türkçe ve İngilizce büyük harfleri aynı yere indirir", () => {
  expect(fold("İstanbul")).toBe("istanbul");
  expect(fold("ISTANBUL")).toBe("istanbul");
  expect(fold("Işık Çağrı ÖĞÜŞ")).toBe("isik cagri ogus");
  expect(fold("TITLE")).toBe("title");
});

const cfg = DEFAULT_CONFIG;
const task = (over: Partial<DocMeta>): DocMeta => ({
  path: "tasks/KES-1", kind: "task", title: "", num: 1, ref: "KES-1", status: "todo", tags: [], priority: null, sprint: null, after: [],
  created: null, closed: null, source: null, start: null, end: null, carried: [], todos: { done: 0, total: 0 },
  comments: 0, updated: 0, fields: {}, ...over,
});
const sprint2 = task({ kind: "sprint", num: 2, status: null });
const today = "2026-12-10";

describe("açık sprint yokken", () => {
  test("bütün açık işler Board'dadır; yerleri backlog olarak kalır", () => {
    for (const status of ["todo", "in-progress", "ready-for-test", "in-test", "blocked"]) {
      expect(onBoard(cfg, task({ status }), null, today)).toBe(true);
      expect(placeOf(cfg, task({ status }), null, today)).toBe("backlog");
    }
  });

  test("sprintsiz kapanan iş 7 gün Board'da kalır, sonra arşive düşer", () => {
    const done = (closed: string | null, sprint: number | null = null) => task({ status: "done", closed, sprint });
    expect(placeOf(cfg, done("2026-12-10"), null, today)).toBe("board");
    expect(placeOf(cfg, done("2026-12-03"), null, today)).toBe("board");
    expect(placeOf(cfg, done("2026-12-02"), null, today)).toBe("archive");
    expect(onBoard(cfg, done("2026-12-03"), null, today)).toBe(true);
    expect(onBoard(cfg, done("2026-12-02"), null, today)).toBe(false);
    expect(BOARD_DAYS).toBe(7);
    // Tarihsiz kapalı iş ve kapanmış bir sprintte biten iş beklemeden arşivdedir.
    expect(placeOf(cfg, done(null), null, today)).toBe("archive");
    expect(placeOf(cfg, done("2026-12-10", 1), null, today)).toBe("archive");
  });
});

test("açık sprint varken Board yalnız sprintin işleridir; sprintsiz kapalı iş hemen arşivdedir", () => {
  expect(placeOf(cfg, task({ sprint: 2 }), sprint2, today)).toBe("board");
  expect(placeOf(cfg, task({ sprint: 2, status: "done", closed: "2026-11-01" }), sprint2, today)).toBe("board");
  expect(placeOf(cfg, task({}), sprint2, today)).toBe("backlog");
  expect(onBoard(cfg, task({}), sprint2, today)).toBe(false);
  expect(placeOf(cfg, task({ status: "done", closed: today }), sprint2, today)).toBe("archive");
  expect(onBoard(cfg, task({ status: "done", closed: today }), sprint2, today)).toBe(false);
});

test("planlanan sprintteki iş backlog'da ve arşivde görünmez; açık sprint yokken açık olanlar Board'dadır", () => {
  const planned = new Set([3]);
  const next = task({ sprint: 3 });
  const done = task({ sprint: 3, status: "done", closed: today });
  for (const active of [sprint2, null]) {
    expect(placeOf(cfg, next, active, today, planned)).toBe("planned");
    expect(placeOf(cfg, done, active, today, planned)).toBe("planned");
  }
  expect(onBoard(cfg, next, sprint2, today, planned)).toBe(false);
  expect(onBoard(cfg, next, null, today, planned)).toBe(true);
  expect(onBoard(cfg, done, null, today, planned)).toBe(false);
});
