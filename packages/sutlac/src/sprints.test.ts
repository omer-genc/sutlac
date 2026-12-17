import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_CONFIG, serializeConfig } from "./config";
import { DocStore } from "./docs";
import { today } from "./edit";
import { type SprintInput, createSprint, finishSprint, moveTasks, setSprintFields, startSprint } from "./sprint-ops";
import { activeSprint, plannedSprints, sprintState } from "./sprints";

const cfg = { ...DEFAULT_CONFIG, prefix: "KES" };
let repo: string;
let store: DocStore;
const path = (rel: string) => join(repo, "docs", rel);
const read = (rel: string) => readFileSync(path(rel), "utf8");
const task = (n: number, status = "todo", sprint: number | "" = "") =>
  writeFileSync(path(`tasks/KES-${n}.md`), `---\nid: KES-${n}\ntitle: İş ${n}\nstatus: ${status}\ntags: []\npriority: normal\nsprint: ${sprint}\ncreated: 2026-10-01\nclosed:${status === "done" ? " 2026-10-02" : ""}\n---\n\n## Acceptance\n1. x\n`);
const sprintOf = (n: number) => store.get(`tasks/KES-${n}`)!.sprint;
const state = (n: number) => sprintState(store.get(`sprints/sprint-${n}`)!);
/** 0.7 ve öncesinin sprint dosyası: `status` alanı yok. */
const legacy = (n: number, closed = "") => writeFileSync(path(`sprints/sprint-${n}.md`), `---\nname: Eski\nstart: 2026-10-01\nend: 2026-10-15\nclosed:${closed ? ` ${closed}` : ""}\n---\n\n## Goal\n`);

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "sutlac-sprints-"));
  for (const d of ["tasks", "sprints"]) mkdirSync(path(d), { recursive: true });
  writeFileSync(path("config.json"), serializeConfig(cfg));
  store = new DocStore(path("."), "KES");
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe("sprint durumu", () => {
  test("status alanı olmayan eski dosyalar closed tarihine göre okunur", () => {
    legacy(1, "2026-10-15");
    legacy(2);
    expect([state(1), state(2)]).toEqual(["closed", "active"]);
    expect(activeSprint(store.list())?.num).toBe(2);
  });

  test("aktif sprint sürerken istenen sayıda sprint planlanır, hiçbiri kendiliğinden başlamaz", () => {
    legacy(1);
    for (let n = 2; n <= 6; n++) expect(createSprint(store, cfg, { name: `Plan ${n}` }, true)).toBe(n);
    expect(activeSprint(store.list())?.num).toBe(1);
    expect(() => createSprint(store, cfg, {}, false)).toThrow("Sprint 1 (Eski) is still active");
    finishSprint(store, cfg);
    expect(activeSprint(store.list())).toBeNull();
    expect(plannedSprints(cfg, store.list()).length).toBe(5);
  });

  test("planlanan sprintler önce beklenene, sonra önceliğe, sonra numaraya göre sıralanır", () => {
    createSprint(store, cfg, { priority: "low" }, true);
    createSprint(store, cfg, { priority: "high", after: "1" }, true);
    createSprint(store, cfg, {}, true);
    createSprint(store, cfg, { priority: "high" }, true);
    expect(plannedSprints(cfg, store.list()).map((s) => s.num)).toEqual([4, 3, 1, 2]);
  });
});

describe("alanlar", () => {
  test("öncelik, sıra ve tarihler yazılır ve boşaltılır; gövde değişmez", () => {
    createSprint(store, cfg, { name: "Bir" }, true);
    createSprint(store, cfg, { name: "İki" }, true);
    setSprintFields(store, cfg, 2, { priority: "high", after: "1", start: "2027-01-01", end: "2027-01-15", name: "Yeni ad" });
    expect(read("sprints/sprint-2.md")).toBe("---\nname: Yeni ad\nstatus: planned\nstart: 2027-01-01\nend: 2027-01-15\nclosed:\npriority: high\nafter: [1]\n---\n\n## Goal\n\n");
    setSprintFields(store, cfg, 2, { after: "none", priority: "" });
    expect(store.get("sprints/sprint-2")).toMatchObject({ after: [], priority: null, title: "Yeni ad" });
  });

  test("geçersiz değer fırlatır, dosya değişmez", () => {
    createSprint(store, cfg, {}, true);
    createSprint(store, cfg, { after: "1" }, true);
    createSprint(store, cfg, { after: "2" }, true);
    const before = read("sprints/sprint-1.md");
    for (const [input, message] of [
      [{ after: "1" }, "cannot come after itself"],
      [{ after: "3" }, "sprint 3 already comes after sprint 1"],
      [{ after: "9" }, "sprint 9 does not exist"],
      [{ priority: "urgent" }, "valid: high, normal, low"],
      [{ end: "2026-02-31" }, "not a valid end date"],
      [{ start: "2027-02-01", end: "2027-01-01" }, "is before the start date"],
      [{ status: "active" } as SprintInput, "settable fields"],
    ] as [SprintInput, string][]) expect(() => setSprintFields(store, cfg, 1, input)).toThrow(message);
    expect(read("sprints/sprint-1.md")).toBe(before);
  });
});

describe("başlatma ve kapatma", () => {
  test("planlanan sprint bugün başlar; aktif sprint ya da bitmemiş önceki sprint engeller", () => {
    legacy(1);
    createSprint(store, cfg, { start: "2099-01-01", end: "2099-01-15" }, true);
    createSprint(store, cfg, { after: "2" }, true);
    expect(() => startSprint(store, cfg, 2)).toThrow("Sprint 1 (Eski) is still active");
    expect(() => startSprint(store, cfg, 1)).toThrow("already active");
    finishSprint(store, cfg);
    expect(() => startSprint(store, cfg, 1)).toThrow("is closed");
    expect(() => startSprint(store, cfg, 3)).toThrow("Sprint 3 comes after Sprint 2, which is not finished");
    startSprint(store, cfg, 2);
    expect(store.get("sprints/sprint-2")).toMatchObject({ status: "active", start: today(), end: "2099-01-15" });
    finishSprint(store, cfg);
    startSprint(store, cfg, 3);
    expect(state(3)).toBe("active");
  });

  test("force önceki sprint bitmeden başlatır; geçmiş hedef bitiş yenilenir", () => {
    createSprint(store, cfg, {}, true);
    createSprint(store, cfg, { after: "1", end: "2020-01-01" }, true);
    startSprint(store, cfg, 2, { force: true });
    expect(store.get("sprints/sprint-2")!.end! > today()).toBe(true);
  });

  test("bitmemiş işler seçilen planlanan sprinte ya da backlog'a gider, bitenler sprintte kalır", () => {
    legacy(1);
    createSprint(store, cfg, {}, true);
    task(1, "in-progress", 1);
    task(2, "done", 1);
    expect(finishSprint(store, cfg, 2)).toMatchObject({ num: 1, carried: 1 });
    expect([sprintOf(1), sprintOf(2)]).toEqual([2, 1]);
    expect(store.get("sprints/sprint-1")).toMatchObject({ status: "closed", closed: today(), carried: [1] });
    expect(read("sprints/sprint-1.md")).toContain("## Carried over\n\nMoved to Sprint 2:\n\n- KES-1 İş 1\n");
    expect(state(2)).toBe("planned");
    startSprint(store, cfg, 2);
    finishSprint(store, cfg);
    expect(sprintOf(1)).toBeNull();
    expect(() => finishSprint(store, cfg)).toThrow("No active sprint");
  });

  test("geçersiz hedefte sprint kapanmaz", () => {
    legacy(1, "2026-10-15");
    legacy(2);
    task(1, "todo", 2);
    for (const to of [1, 2, 9]) expect(() => finishSprint(store, cfg, to)).toThrow();
    expect([state(2), sprintOf(1)]).toEqual(["active", 2]);
  });
});

test("işler sprintler ve backlog arasında taşınır; biri geçersizse hiçbiri taşınmaz", () => {
  legacy(1);
  legacy(3, "2026-10-15");
  createSprint(store, cfg, {}, true);
  for (const n of [1, 2]) task(n);
  expect(moveTasks(store, cfg, ["KES-1", "KES-2"], 4)).toEqual(["KES-1", "KES-2"]);
  expect(moveTasks(store, cfg, ["KES-1", "KES-2"], 4)).toEqual([]);
  expect(moveTasks(store, cfg, ["KES-1"], 1)).toEqual(["KES-1"]);
  expect(moveTasks(store, cfg, ["KES-2"], null)).toEqual(["KES-2"]);
  expect([sprintOf(1), sprintOf(2)]).toEqual([1, null]);
  expect(() => moveTasks(store, cfg, ["KES-2", "KES-404"], 4)).toThrow("KES-404 does not exist");
  expect(() => moveTasks(store, cfg, ["KES-2"], 3)).toThrow("is closed");
  expect(sprintOf(2)).toBeNull();
});

test("komut satırı: sprint planla, iş ekle, kapat, başlat; --ready planlanan sprintin işini vermez", () => {
  const run = (...args: string[]) => {
    const p = Bun.spawnSync(["bun", join(import.meta.dir, "cli.ts"), ...args], { cwd: repo, stdin: "ignore" });
    return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() };
  };
  const refs = (...args: string[]) => run("list", ...args).out.split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split("|")[0]);
  legacy(1);
  task(1, "todo", 1);
  task(2);
  task(3);
  expect(run("sprint", "plan", "Canlıya Geçiş", "--priority", "high", "--after", "1").out).toContain("Sprint 2 (Canlıya Geçiş) planned");
  expect(run("sprint", "add", "2", "KES-2").out.trim()).toBe("KES-2 moved to Sprint 2 (Canlıya Geçiş)");
  expect(run("sprint").out).toBe("# sprint|status|priority|after|start|end|done/total|title\n1|active|||2026-10-01|2026-10-15|0/1|Eski\n2|planned|high|1|||0/1|Canlıya Geçiş\n");
  expect(run("list").out).toContain("# active sprint: 1 Eski\n# planned sprints: 2 Canlıya Geçiş\n# task|");
  expect(refs("--ready")).toEqual(["KES-1", "KES-3"]);
  expect(refs("--ready", "--sprint", "2")).toEqual(["KES-2"]);
  expect(refs("--sprint", "none")).toEqual(["KES-3"]);
  expect(run("check").code).toBe(0);
  expect(run("sprint", "start", "2").err).toContain("is still active");
  expect(run("sprint", "finish", "--to").code).toBe(1);
  expect(run("sprint", "finish", "--to", "2").out).toContain("Sprint 1 (Eski) closed · 1 unfinished task(s) moved to Sprint 2");
  expect(run("sprint", "start", "2").code).toBe(0);
  expect(refs("--ready")).toEqual(["KES-1", "KES-2", "KES-3"]);
  expect(run("check").code).toBe(0);
});
