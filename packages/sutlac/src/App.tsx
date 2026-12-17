import "./index.css";
import { Plus } from "@phosphor-icons/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useConfig, useDoc, useDocs, useLiveReload } from "@/api/queries";
import { Sidebar } from "@/components/layout/Sidebar";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { NewTaskDialog } from "@/components/task/NewTaskDialog";
import { TaskDialog } from "@/components/task/TaskDialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Toaster } from "@/components/ui/sonner";
import { BacklogPage } from "@/components/views/BacklogPage";
import { BoardView, boardOrder } from "@/components/views/BoardView";
import { DocsPage } from "@/components/views/DocsPage";
import { Filters } from "@/components/views/Filters";
import { ListView, groupTasks } from "@/components/views/ListView";
import { SprintHeader, StartPlannedButton, StartSprintButton } from "@/components/views/SprintControls";
import { SprintsPage } from "@/components/views/SprintsPage";
import { openRefs, waitingOn } from "./deps";
import { activeSprint, plannedNums, plannedSprints, sprintState } from "./sprints";
import { isOpen, sprintOption } from "@/lib/display";
import { matchesTask, onBoard, placeOf, sortTasks, todayISO } from "@/lib/filter";
import { useViewState, type Page, type ViewState } from "@/lib/url";
import { cn, plural } from "@/lib/utils";
import { WaitingProvider } from "@/lib/waiting";

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });

const TITLES: Record<Page, string> = {
  board: "Board",
  backlog: "Backlog",
  tasks: "All tasks",
  sprints: "Sprints",
  archive: "Archive",
  docs: "Docs",
  settings: "Settings",
};

/** Board seçicisinde "sprint yok": bütün açık işler. */
const ALL = "all";

function Shell() {
  useLiveReload();
  const { data: cfg } = useConfig();
  const { data: docs = [] } = useDocs();
  const { state: st, task, set, go, openTask } = useViewState();
  const { data: taskDoc } = useDoc(task);
  const [newTask, setNewTask] = useState(false);

  const tasks = useMemo(() => docs.filter((d) => d.kind === "task"), [docs]);
  const sprints = useMemo(() => docs.filter((d) => d.kind === "sprint"), [docs]);
  const active = useMemo(() => activeSprint(docs), [docs]);
  const planned = useMemo(() => (cfg ? plannedSprints(cfg, docs) : []), [cfg, docs]);
  const future = useMemo(() => plannedNums(docs), [docs]);
  // İşlerin taşınabileceği sprintler ve Board'un gösterdiği sprint (seçilmediyse aktif olan).
  const targets = useMemo(() => (active ? [active, ...planned] : planned), [active, planned]);
  const shown = (st.page === "board" && sprints.find((s) => s.num === st.sprint)) || active;
  // Beklediği iş hâlâ açık olan işler (`after:`); kartlar ve satırlar işaret gösterir.
  const waiting = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!cfg) return map;
    const open = openRefs(cfg, tasks);
    for (const d of tasks) {
      const refs = isOpen(cfg, d) ? waitingOn(d, open) : [];
      if (refs.length) map.set(d.path, refs);
    }
    return map;
  }, [cfg, tasks]);

  /** Bir belgeyi türüne göre açar: iş diyalogda, sprint ve doküman kendi sayfasında. */
  const openDoc = (path: string) => {
    const d = docs.find((x) => x.path === path);
    if (!d || d.kind === "task") return openTask(path);
    if (d.kind === "sprint") return go("sprints", { sprint: d.num });
    go("docs", { doc: path });
  };

  const openBoard = (num: number) => go("board", { sprint: num === active?.num ? null : num });

  // Eski linkler (`#/knowledge/x`, `#/sprints/sprint-2`) ilgili sayfaya yönlenir.
  useEffect(() => {
    const h = location.hash.slice(2);
    if (!h || task || !docs.length) return;
    if (docs.some((d) => d.path === h)) openDoc(h);
  }, [docs.length]);

  // Sprintsiz Board'da kapanan iş birkaç gün kalır; yer hesabı bugüne bağlıdır.
  const today = todayISO();
  const place = (d: (typeof tasks)[number]) => (cfg ? placeOf(cfg, d, active, today, future) : "backlog");
  const filtered = useMemo(() => (cfg ? tasks.filter((d) => matchesTask(cfg, st, d)) : []), [cfg, st, tasks]);
  const board = useMemo(() => (cfg ? filtered.filter((d) => (shown ? d.sprint === shown.num : onBoard(cfg, d, null, today, future))) : []), [cfg, filtered, shown, future, today]);
  const backlog = useMemo(() => filtered.filter((d) => place(d) === "backlog"), [filtered, active, future, today]);
  const archive = useMemo(
    () => (cfg ? sortTasks(cfg, "num-desc", filtered.filter((d) => place(d) === "archive")).sort((a, b) => (b.closed ?? "").localeCompare(a.closed ?? "")) : []),
    [filtered, active, future, today],
  );
  const all = useMemo(() => (cfg ? sortTasks(cfg, st.sort, filtered) : []), [cfg, filtered, st.sort]);

  // j/k gezinmesi ekranda görünen sırayı izler.
  const visible = useMemo(() => {
    if (!cfg) return [];
    if (st.page === "board") {
      const cols = boardOrder(cfg, board);
      return cfg.statuses.filter((s) => s.board).flatMap((s) => (cols.get(s.id) ?? []).map((d) => d.path));
    }
    if (st.page === "backlog") return sortTasks(cfg, "priority", backlog).map((d) => d.path);
    if (st.page === "archive") return groupTasks(cfg, "closed", archive).flatMap((g) => g.items.map((d) => d.path));
    if (st.page === "tasks") return groupTasks(cfg, st.group, all).flatMap((g) => g.items.map((d) => d.path));
    return [];
  }, [cfg, st, board, backlog, archive, all]);

  const step = (dir: 1 | -1) => {
    if (!visible.length) return;
    const i = task ? visible.indexOf(task) : -1;
    openTask(visible[i < 0 ? 0 : Math.min(Math.max(i + dir, 0), visible.length - 1)]!);
  };

  // Kısayollar: / ara, j/k sonraki/önceki iş, c yeni iş (Dialog kendi Esc'ini yönetir).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true], [role=listbox], [role=menu], [role=dialog] [cmdk-root]")) return;
      if (e.metaKey || e.ctrlKey || e.altKey || newTask) return;
      if (e.key === "/") {
        e.preventDefault();
        openTask(null);
        document.querySelector<HTMLInputElement>("[data-search]")?.focus();
      } else if ((e.key === "j" || e.key === "k") && visible.length) {
        e.preventDefault();
        step(e.key === "j" ? 1 : -1);
      } else if (e.key === "c" && !task && ["board", "backlog", "tasks"].includes(st.page)) {
        e.preventDefault();
        setNewTask(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (cfg) document.title = cfg.title;
  }, [cfg?.title]);

  if (!cfg) return null;

  const past = sprints.filter((s) => sprintState(s) === "closed").sort((a, b) => (b.num ?? 0) - (a.num ?? 0));
  const boards = [
    ...(active ? [] : [{ id: ALL, label: "All open tasks" }]),
    ...[...targets, ...past].map((s) => ({ id: String(s.num), label: sprintState(s) === "closed" ? `${sprintOption(s)} (closed)` : sprintOption(s) })),
  ];

  const counts: Partial<Record<Page, number>> = {
    board: tasks.filter((d) => onBoard(cfg, d, active, today, future)).length,
    backlog: tasks.filter((d) => placeOf(cfg, d, active, today, future) === "backlog").length,
    tasks: tasks.filter((d) => isOpen(cfg, d)).length,
    sprints: sprints.length || undefined,
    archive: tasks.filter((d) => placeOf(cfg, d, active, today, future) === "archive").length,
    docs: docs.filter((d) => d.kind === "doc").length,
  };
  const taskPage = ["board", "backlog", "tasks", "archive"].includes(st.page);
  const shownCount = { board: board.length, backlog: backlog.length, tasks: all.length, archive: archive.length }[st.page as "board"];

  return (
    <WaitingProvider value={waiting}>
    <div className="flex h-svh bg-sidebar">
      <Sidebar page={st.page} counts={counts} sprints={sprints} planned={planned} openSprint={st.sprint} onGo={(p) => go(p, { sprint: null })} onOpenSprint={(n) => go("sprints", { sprint: n })} onOpenBoard={openBoard} />
      <main className="m-0 flex min-w-0 flex-1 flex-col overflow-hidden bg-background md:my-2 md:mr-2 md:rounded-xl md:shadow-sm">
        {taskPage && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b p-3">
            <h2 className="mr-1 ml-1 text-sm font-semibold">{TITLES[st.page]}</h2>
            {st.page === "board" && sprints.length > 0 && (
              // Her sprintin kendi board'u: aktif, planlananlar (sırayla), kapanmışlar (en yeni üstte).
              <Select items={Object.fromEntries(boards.map((b) => [b.id, b.label]))} value={shown ? String(shown.num) : ALL} onValueChange={(v) => v && set({ sprint: v === ALL || Number(v) === active?.num ? null : Number(v) })}>
                <SelectTrigger className="h-8 max-w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="w-auto max-w-80 min-w-(--anchor-width)">
                  {boards.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Filters cfg={cfg} st={st} set={set} />
            {st.page === "tasks" && (
              <>
                <Select
                  items={{ open: "Open", all: "All", ...Object.fromEntries(cfg.statuses.map((s) => [s.id, s.label])) }}
                  value={st.status}
                  onValueChange={(v) => {
                    if (v) set({ status: v })
                  }}
                >
                  <SelectTrigger className="h-8 w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="all">All</SelectItem>
                    {cfg.statuses.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  items={{ "num-desc": "Newest", "num-asc": "Oldest", priority: "By priority", updated: "Recently updated" }}
                  value={st.sort} onValueChange={(v) => set({ sort: v as ViewState["sort"] })}>
                  <SelectTrigger className="h-8 w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="num-desc">Newest</SelectItem>
                    <SelectItem value="num-asc">Oldest</SelectItem>
                    <SelectItem value="priority">By priority</SelectItem>
                    <SelectItem value="updated">Recently updated</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  items={{ status: "Group by status", tags: "Group by tag", none: "No grouping" }}
                  value={st.group} onValueChange={(v) => set({ group: v as ViewState["group"] })}>
                  <SelectTrigger className="h-8 w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="status">Group by status</SelectItem>
                    <SelectItem value="tags">Group by tag</SelectItem>
                    <SelectItem value="none">No grouping</SelectItem>
                  </SelectContent>
                </Select>
              </>
            )}
            <div className="ml-auto flex items-center gap-3">
              {st.page === "board" && shown && (
                <SprintHeader key={shown.path} sprint={shown} sprints={sprints} planned={planned} tasks={tasks.filter((d) => d.sprint === shown.num)} cfg={cfg} onOpen={() => go("sprints", { sprint: shown.num })} />
              )}
              {(st.page !== "board" || !shown) && <span className="text-xs text-muted-foreground">{shownCount} {plural(shownCount, "task")}</span>}
              {st.page === "board" && !shown && planned[0] && <StartPlannedButton sprint={planned[0]} sprints={sprints} />}
              {st.page === "board" && !shown && !planned.length && <StartSprintButton next={Math.max(0, ...sprints.map((s) => s.num ?? 0)) + 1} />}
              {st.page === "tasks" && (
                <Button size="sm" onClick={() => setNewTask(true)} title="New task (c)">
                  <Plus /> New task
                </Button>
              )}
            </div>
          </div>
        )}
        <div className={cn("min-h-0 flex-1", st.page === "board" || st.page === "docs" || st.page === "backlog" ? "overflow-hidden" : "overflow-y-auto")}>
          {st.page === "board" && <BoardView cfg={cfg} list={board} selected={task} onOpen={openTask} onNew={() => setNewTask(true)} />}
          {st.page === "backlog" && <BacklogPage cfg={cfg} list={backlog} targets={targets} onOpen={openTask} onNew={() => setNewTask(true)} />}
          {st.page === "tasks" && <ListView cfg={cfg} groups={groupTasks(cfg, st.group, all)} selected={task} onOpen={openTask} />}
          {st.page === "archive" && (
            <ListView cfg={cfg} groups={groupTasks(cfg, "closed", archive)} selected={task} onOpen={openTask} empty="No tasks in the archive. Closed tasks move here once their sprint is finished; without a sprint, a week after they are closed." />
          )}
          {st.page === "sprints" && <SprintsPage cfg={cfg} docs={docs} selected={st.sprint} onSelect={(n) => set({ sprint: n })} onOpenBoard={openBoard} onOpenTask={openTask} onOpenDoc={openDoc} />}
          {st.page === "docs" && <DocsPage cfg={cfg} docs={docs} selected={st.doc} onSelect={(p) => set({ doc: p })} onOpenDoc={openDoc} />}
          {st.page === "settings" && <SettingsPage cfg={cfg} docs={docs} />}
        </div>
      </main>
      <TaskDialog
        doc={task ? taskDoc : undefined}
        cfg={cfg}
        sprints={sprints}
        tasks={tasks}
        onClose={() => openTask(null)}
        onOpenDoc={openDoc}
        onOpenSprint={(n) => {
          openTask(null);
          go("sprints", { sprint: n });
        }}
        onStep={step}
      />
      {newTask && (
        <NewTaskDialog
          cfg={cfg}
          defaultTag={st.tags[0] ?? ""}
          sprints={targets}
          defaultSprint={st.page === "board" && shown && sprintState(shown) !== "closed" ? shown.num : null}
          onClose={() => setNewTask(false)}
          onCreated={(path) => {
            setNewTask(false);
            openTask(path);
          }}
        />
      )}
      <Toaster richColors />
    </div>
    </WaitingProvider>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Shell />
    </QueryClientProvider>
  );
}
