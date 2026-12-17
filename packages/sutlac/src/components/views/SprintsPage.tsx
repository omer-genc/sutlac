import { Archive, ArrowLeft, CalendarBlank, Flag, Hourglass, Kanban, TextT } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import type { Config, DocMeta } from "@/api/client";
import { useDoc, useSprintFields } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { BodyEditor, OptionSelect } from "@/components/task/DocParts";
import { PropertyRow } from "@/components/task/PropertyRow";
import { SprintOrderPicker } from "@/components/task/SprintOrderPicker";
import { PriorityBadge, TagBadges, StatusIcon, isOpen, sprintLabel } from "@/lib/display";
import { plural } from "@/lib/utils";
import { activeSprint, comesAfter, plannedSprints, sprintState } from "../../sprints";
import { MoveTasks } from "./MoveTasks";
import { PlanSprintButton, SprintBadge, StartPlannedButton, isoDay } from "./SprintControls";

// inci-doc SprintsPage / SprintDetailPage: aktif sprint Board'da yürür; gelecek sprintler
// burada planlanır (öncelik, sıra, tarihler), kapanan sprintler burada işleri ve devredilenleriyle kalır. Sprint hedefi/retrosu sprint dosyasının gövdesidir.

const period = (s: DocMeta) => [s.start, s.closed ?? s.end].filter(Boolean).join(" → ");

export function SprintsPage({
  cfg,
  docs,
  selected,
  onSelect,
  onOpenBoard,
  onOpenTask,
  onOpenDoc,
}: {
  cfg: Config;
  docs: DocMeta[];
  selected: number | null;
  onSelect: (num: number | null) => void;
  onOpenBoard: (num: number) => void;
  onOpenTask: (path: string) => void;
  onOpenDoc: (path: string) => void;
}) {
  // Aktif, sonra planlananlar başlama sırasıyla, sonra kapananlar (en yeni üstte).
  const past = docs.filter((d) => d.kind === "sprint" && sprintState(d) === "closed").sort((a, b) => (b.num ?? 0) - (a.num ?? 0));
  const running = docs.filter((d) => d.kind === "sprint" && sprintState(d) === "active");
  const sprints = [...running, ...plannedSprints(cfg, docs), ...past];
  const tasks = docs.filter((d) => d.kind === "task");
  const sprint = sprints.find((s) => s.num === selected);
  if (sprint) return <SprintDetail key={sprint.path} cfg={cfg} sprint={sprint} sprints={sprints} tasks={tasks} onOpenBoard={() => onOpenBoard(sprint.num!)} onBack={() => onSelect(null)} onOpenTask={onOpenTask} onOpenDoc={onOpenDoc} />;

  return (
    <div className="mx-auto flex max-w-3xl flex-col px-6 pt-3 pb-10 sm:px-10">
      <div className="mt-2 flex items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Sprints</h1>
        <PlanSprintButton cfg={cfg} sprints={sprints} onCreated={onSelect} />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        The active sprint runs on the Board. Planned sprints wait here in the order they will start, and start only when you start them. Finished sprints stay here with their tasks and carried-over tasks. Each sprint is a file under <code className="rounded bg-muted px-1 font-mono text-xs">docs/sprints/</code>.
      </p>
      <div className="mt-6">
        {sprints.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">No sprints yet. Plan one here or start one from the Board.</p>
        ) : (
          <div className="flex flex-col divide-y rounded-lg border">
            {sprints.map((s) => {
              const own = tasks.filter((t) => t.sprint === s.num);
              const done = own.filter((t) => !isOpen(cfg, t)).length;
              const pct = own.length ? Math.round((done / own.length) * 100) : 0;
              const stats = [`${done}/${own.length} ${plural(own.length, "task")}`, s.carried.length ? `${s.carried.length} carried over` : null].filter(Boolean);
              return (
                <button key={s.path} onClick={() => onSelect(s.num)} className="flex items-center gap-3 px-4 py-3 text-left text-sm hover:bg-muted">
                  <SprintIcon sprint={s} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{sprintLabel(s)}</span>
                      <SprintBadge sprint={s} />
                      {sprintState(s) === "planned" && <PriorityBadge cfg={cfg} priority={s.priority} />}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{[period(s), sprintState(s) === "planned" && s.after.length ? `after Sprint ${s.after.join(", ")}` : null].filter(Boolean).join(" · ")}</div>
                  </div>
                  <div className="hidden w-24 sm:block">
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted-foreground/15">
                      <div className="h-full rounded-full bg-label-green" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{stats.join(" · ")}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function SprintIcon({ sprint }: { sprint: DocMeta }) {
  const state = sprintState(sprint);
  if (state === "active") return <Flag className="size-4 shrink-0 text-label-blue" weight="fill" />;
  if (state === "planned") return <CalendarBlank className="size-4 shrink-0 text-label-blue" />;
  return <Archive className="size-4 shrink-0 text-muted-foreground" />;
}

/** `selected` verilirse satırlar seçilebilir (toplu taşıma için). */
function TaskRows({ cfg, rows, onOpen, selected, onToggle }: { cfg: Config; rows: DocMeta[]; onOpen: (path: string) => void; selected?: ReadonlySet<string>; onToggle?: (path: string, on: boolean) => void }) {
  if (!rows.length) return <p className="px-3 py-3 text-sm text-muted-foreground">None.</p>;
  return (
    <div className="flex flex-col divide-y rounded-lg border">
      {rows.map((d) => (
        <div key={d.path} className="flex items-center hover:bg-muted/60">
          {selected && <Checkbox className="ml-3" aria-label={`Select ${d.ref}`} checked={selected.has(d.path)} onCheckedChange={(v) => onToggle?.(d.path, v === true)} />}
          <button onClick={() => onOpen(d.path)} className="group flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left text-sm">
            <StatusIcon cfg={cfg} status={d.status} />
            <span className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">{d.ref}</span>
            <span className="min-w-0 flex-1 truncate group-hover:underline">{d.title}</span>
            <span className="hidden items-center gap-1.5 sm:flex">
              <PriorityBadge cfg={cfg} priority={d.priority} />
              <TagBadges cfg={cfg} tags={d.tags} />
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}

/** Planlanan sprintin ayarları: ad, tarihler, öncelik ve hangi sprintlerden sonra geldiği. */
function PlanProps({ cfg, sprint, sprints }: { cfg: Config; sprint: DocMeta; sprints: DocMeta[] }) {
  const save = useSprintFields(sprint.num!);
  const current = sprint.fields.name ?? "";
  const [name, setName] = useState(current);
  useEffect(() => setName(current), [current]);
  const day = (v: string | null) => (v ? new Date(`${v}T00:00:00`) : undefined);
  const iso = (d: Date | undefined) => (d ? isoDay(d.getTime()) : "");
  // Bu sprintten sonra gelen bir sprint seçilemez (döngü olur).
  const candidates = sprints.filter((s) => s.num !== sprint.num && (sprintState(s) !== "closed" || sprint.after.includes(String(s.num))) && !comesAfter(sprints, s.num!, sprint.num!));
  return (
    <div className="mt-4 flex flex-col">
      <PropertyRow icon={<TextT className="size-4" />} label="Name">
        <Input
          value={name}
          placeholder="—"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() !== current && save.mutate({ name: name.trim() })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="border-transparent bg-transparent shadow-none hover:bg-muted dark:bg-transparent"
        />
      </PropertyRow>
      <PropertyRow icon={<Flag className="size-4" />} label="Priority">
        <OptionSelect value={sprint.priority} options={cfg.priorities} empty="—" onChange={(v) => save.mutate({ priority: v ?? "" })} />
      </PropertyRow>
      <PropertyRow icon={<Hourglass className="size-4" />} label="Comes after">
        <SprintOrderPicker sprints={candidates} value={sprint.after} onChange={(after) => save.mutate({ after: after.join(",") })} />
      </PropertyRow>
      <PropertyRow icon={<CalendarBlank className="size-4" />} label="Planned dates">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          <DatePicker value={day(sprint.start)} onChange={(d) => save.mutate({ start: iso(d) })} placeholder="Start" className="w-auto" />
          <span className="text-muted-foreground">→</span>
          <DatePicker value={day(sprint.end)} onChange={(d) => save.mutate({ end: iso(d) })} placeholder="End" className="w-auto" />
        </div>
      </PropertyRow>
    </div>
  );
}

function SprintDetail({
  cfg,
  sprint,
  sprints,
  tasks,
  onOpenBoard,
  onBack,
  onOpenTask,
  onOpenDoc,
}: {
  cfg: Config;
  sprint: DocMeta;
  sprints: DocMeta[];
  tasks: DocMeta[];
  onOpenBoard: () => void;
  onBack: () => void;
  onOpenTask: (path: string) => void;
  onOpenDoc: (path: string) => void;
}) {
  const { data: doc } = useDoc(sprint.path);
  const own = tasks.filter((t) => t.sprint === sprint.num).sort((a, b) => (b.num ?? 0) - (a.num ?? 0));
  const carried = sprint.carried.map((n) => tasks.find((t) => t.num === n)).filter((t): t is DocMeta => !!t);
  const done = own.filter((t) => !isOpen(cfg, t));
  const state = sprintState(sprint);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const chosen = own.filter((t) => selected.has(t.path));
  const active = activeSprint(sprints);
  const targets = [...(active ? [active] : []), ...plannedSprints(cfg, sprints)].filter((s) => s.num !== sprint.num);
  const toggle = (path: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      on ? next.add(path) : next.delete(path);
      return next;
    });
  return (
    <div className="mx-auto flex max-w-3xl flex-col px-6 pt-3 pb-10 sm:px-10">
      <Button variant="ghost" size="sm" className="-ml-2 self-start text-muted-foreground" onClick={onBack}>
        <ArrowLeft /> Sprints
      </Button>
      <div className="mt-2 flex items-center gap-2">
        <h1 className="text-3xl font-bold">{sprintLabel(sprint)}</h1>
        <SprintBadge sprint={sprint} />
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={onOpenBoard}>
            <Kanban /> Open board
          </Button>
          {state === "planned" && <StartPlannedButton sprint={sprint} sprints={sprints} />}
        </div>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {period(sprint) && `${period(sprint)} · `}{done.length}/{own.length} {plural(own.length, "task")} done · <span className="font-mono text-xs">{sprint.path}.md</span>
      </p>
      {state === "planned" && <PlanProps cfg={cfg} sprint={sprint} sprints={sprints} />}
      <Separator className="my-4" />
      {doc ? <BodyEditor key={doc.path} doc={doc} onOpenDoc={onOpenDoc} /> : <div className="min-h-40" />}
      <Separator className="my-6" />
      <div className="mb-2 flex min-h-7 items-center justify-between">
        <h3 className="text-sm font-semibold">
          Tasks <span className="text-xs font-normal text-muted-foreground">{own.length}</span>
        </h3>
        {chosen.length > 0 && <MoveTasks variant="outline" tasks={chosen} targets={targets} backlog onMoved={() => setSelected(new Set())} label={`Move selected (${chosen.length})`} />}
      </div>
      <TaskRows cfg={cfg} rows={own} onOpen={onOpenTask} {...(state !== "closed" && { selected, onToggle: toggle })} />
      {state === "closed" && (
        <>
          <h3 className="mt-6 mb-2 text-sm font-semibold">
            Carried over <span className="text-xs font-normal text-muted-foreground">{carried.length}</span>
          </h3>
          <TaskRows cfg={cfg} rows={carried} onOpen={onOpenTask} />
        </>
      )}
    </div>
  );
}
