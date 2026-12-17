import { useState } from "react";
import type { Config, DocMeta } from "@/api/client";
import { useCreateSprint, useFinishSprint, useStartSprint } from "@/api/queries";
import { OptionSelect } from "@/components/task/DocParts";
import { SprintOrderPicker } from "@/components/task/SprintOrderPicker";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { isOpen, sprintLabel } from "@/lib/display";
import { plural } from "@/lib/utils";
import { sprintState, unfinishedBefore } from "../../sprints";

// inci-doc SprintHeader / StartSprintForm / FinishSprintButton karşılıkları (sprint başlatma burada bir düğme). Sprint bir
// dosyadır (`sprints/sprint-N.md`): planlanır (`status: planned`), kullanıcı başlatınca aktif olur, bitirmek
// `closed` tarihini yazar.

const DAY = 86_400_000;
export const isoDay = (ms: number) => new Date(ms).toLocaleDateString("sv-SE");

function remaining(end: string | null): string | null {
  if (!end) return null;
  const d = Math.round((new Date(`${end}T00:00:00`).getTime() - new Date(isoDay(Date.now()) + "T00:00:00").getTime()) / DAY);
  if (d > 0) return `${d} ${plural(d, "day")} left`;
  if (d === 0) return "ends today";
  return `${-d} ${plural(-d, "day")} overdue`;
}

/** "Sprint 3 — ad · 4 gün kaldı · 5/12 iş" + Sprinti bitir. */
export function SprintHeader({ sprint, sprints, planned, tasks, cfg, onOpen }: { sprint: DocMeta; sprints: DocMeta[]; planned: DocMeta[]; tasks: DocMeta[]; cfg: Config; onOpen: () => void }) {
  const done = tasks.filter((t) => !isOpen(cfg, t)).length;
  const state = sprintState(sprint);
  const parts = [state === "active" ? remaining(sprint.end) : state === "closed" ? `closed ${sprint.closed ?? ""}`.trim() : null, `${done}/${tasks.length} ${plural(tasks.length, "task")}`].filter(Boolean);
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-muted-foreground">
        <button className="hover:text-foreground hover:underline" onClick={onOpen}>
          {sprintLabel(sprint)}
        </button>
        {parts.length > 0 && ` · ${parts.join(" · ")}`}
      </span>
      {state === "active" && <FinishSprintButton sprint={sprint} planned={planned} openCount={tasks.length - done} doneCount={done} />}
      {state === "planned" && <StartPlannedButton sprint={sprint} sprints={sprints} />}
    </div>
  );
}

function FinishSprintButton({ sprint, planned, openCount, doneCount }: { sprint: DocMeta; planned: DocMeta[]; openCount: number; doneCount: number }) {
  const finish = useFinishSprint();
  // Bitmemiş işlerin gideceği yer; null backlog.
  const [to, setTo] = useState<string | null>(null);
  const target = planned.find((s) => String(s.num) === to);
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={<Button size="sm" />}
      >
        Finish sprint
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Finish {sprintLabel(sprint)}?</AlertDialogTitle>
          <AlertDialogDescription>
            {doneCount} completed {plural(doneCount, "task")} {doneCount === 1 ? "stays" : "stay"} in the sprint and {doneCount === 1 ? "moves" : "move"} to the archive. {openCount} unfinished {plural(openCount, "task")} {target ? `${openCount === 1 ? "moves" : "move"} to ${sprintLabel(target)}` : `${openCount === 1 ? "returns" : "return"} to the backlog`} and {openCount === 1 ? "is" : "are"} recorded in the sprint file as carried over.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {openCount > 0 && planned.length > 0 && (
          <div className="flex items-center gap-2 text-sm">
            <span className="shrink-0 text-muted-foreground">Move unfinished tasks to</span>
            <OptionSelect value={target ? to : null} options={planned.map((s) => ({ id: String(s.num), label: sprintLabel(s) }))} empty="Backlog" onChange={setTo} />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => finish.mutate(target ? target.num : null)}>Finish sprint</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Açık sprint yokken Board başlığındaki ikincil düğme: sprint isteğe bağlıdır, Board onsuz da çalışır. */
export function StartSprintButton({ next }: { next: number }) {
  const start = useCreateSprint();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [end, setEnd] = useState<Date | undefined>(new Date(Date.now() + 14 * DAY));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button size="sm" variant="outline" />}>Start sprint</PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-3 p-3">
        <PopoverHeader>
          <PopoverTitle>Start Sprint {next}</PopoverTitle>
          <PopoverDescription>
            Optional. With a sprint open, the board shows only the tasks pulled into it; the rest wait in the backlog.
          </PopoverDescription>
        </PopoverHeader>
        <form
          className="flex w-full flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start.mutate({ name: name.trim(), end: end ? isoDay(end.getTime()) : "" }, { onSuccess: () => setOpen(false) });
          }}
        >
          <Input placeholder="Sprint name (optional)" value={name} onChange={(e) => setName(e.target.value)} className="h-8" />
          <DatePicker value={end} onChange={setEnd} placeholder="Target end date (optional)" />
          <Button type="submit" size="sm" disabled={start.isPending}>
            Start sprint
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Planlanan sprinti başlatır. Aktif sprint varken düğme kapalıdır (önce o bitirilir); önce bitmesi
 * gereken bir sprint kaldıysa uyarır ama engellemez.
 */
export function StartPlannedButton({ sprint, sprints }: { sprint: DocMeta; sprints: DocMeta[] }) {
  const start = useStartSprint();
  const [open, setOpen] = useState(false);
  // Plandaki bitiş geçmediyse o kalır; kullanıcı burada değiştirebilir.
  const [end, setEnd] = useState<Date | undefined>(undefined);
  const active = sprints.find((s) => sprintState(s) === "active");
  const before = unfinishedBefore(sprint, sprints);
  const onOpenChange = (next: boolean) => {
    if (next) setEnd(sprint.end && sprint.end >= isoDay(Date.now()) ? new Date(`${sprint.end}T00:00:00`) : new Date(Date.now() + 14 * DAY));
    setOpen(next);
  };
  if (active) {
    return (
      <span title={`${sprintLabel(active)} is still active; finish it first`}>
        <Button size="sm" variant="outline" disabled>
          Start sprint
        </Button>
      </span>
    );
  }
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={<Button size="sm" />}>Start Sprint {sprint.num}</PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-3 p-3">
        <PopoverHeader>
          <PopoverTitle>Start {sprintLabel(sprint)}?</PopoverTitle>
          <PopoverDescription>It becomes the active sprint today and its tasks move to the Board.</PopoverDescription>
        </PopoverHeader>
        {before.length > 0 && <p className="text-xs text-label-amber">Planned to come after {before.map(sprintLabel).join(", ")}, which {before.length === 1 ? "is" : "are"} not finished.</p>}
        <DatePicker value={end} onChange={setEnd} placeholder="Target end date" />
        <Button
          size="sm"
          disabled={start.isPending}
          onClick={() => start.mutate({ num: sprint.num!, end: end && isoDay(end.getTime()), force: before.length > 0 }, { onSuccess: () => setOpen(false) })}
        >
          {before.length > 0 ? "Start anyway" : "Start sprint"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

/** Gelecek sprint ekler: aktif sprint sürerken de açılır, kendiliğinden başlamaz. */
export function PlanSprintButton({ cfg, sprints, onCreated }: { cfg: Config; sprints: DocMeta[]; onCreated: (num: number) => void }) {
  const create = useCreateSprint();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [priority, setPriority] = useState<string | null>(null);
  const [after, setAfter] = useState<string[]>([]);
  const [start, setStart] = useState<Date | undefined>();
  const [end, setEnd] = useState<Date | undefined>();
  const candidates = sprints.filter((s) => sprintState(s) !== "closed").sort((a, b) => (a.num ?? 0) - (b.num ?? 0));
  const reset = () => {
    setName("");
    setPriority(null);
    setAfter([]);
    setStart(undefined);
    setEnd(undefined);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button size="sm" />}>Plan sprint</PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-3 p-3">
        <PopoverHeader>
          <PopoverTitle>Plan Sprint {Math.max(0, ...sprints.map((s) => s.num ?? 0)) + 1}</PopoverTitle>
          <PopoverDescription>A future sprint. It can take tasks right away and starts only when you start it.</PopoverDescription>
        </PopoverHeader>
        <form
          className="flex w-full flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(
              { planned: true, name: name.trim(), priority: priority ?? "", after: after.join(","), start: start ? isoDay(start.getTime()) : "", end: end ? isoDay(end.getTime()) : "" },
              {
                onSuccess: (s) => {
                  setOpen(false);
                  reset();
                  onCreated(s.num!);
                },
              },
            );
          }}
        >
          <Input placeholder="Sprint name (optional)" value={name} onChange={(e) => setName(e.target.value)} className="h-8" />
          <DatePicker value={start} onChange={setStart} placeholder="Planned start (optional)" />
          <DatePicker value={end} onChange={setEnd} placeholder="Planned end (optional)" />
          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            Priority
            <OptionSelect value={priority} options={cfg.priorities} empty="—" onChange={setPriority} />
          </div>
          {candidates.length > 0 && (
            <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
              Comes after
              <SprintOrderPicker sprints={candidates} value={after} onChange={setAfter} />
            </div>
          )}
          <Button type="submit" size="sm" disabled={create.isPending}>
            Plan sprint
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/** Sprintin durumu: Active ya da Planned; kapanmış sprintte rozet yoktur. */
export function SprintBadge({ sprint }: { sprint: DocMeta }) {
  const state = sprintState(sprint);
  if (state === "closed") return null;
  return <Badge variant={state === "active" ? "secondary" : "outline"}>{state === "active" ? "Active" : "Planned"}</Badge>;
}
