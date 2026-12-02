import { useState } from "react";
import type { Config, DocMeta } from "@/api/client";
import { useFinishSprint, useStartSprint } from "@/api/queries";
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
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { isOpen, sprintLabel } from "@/lib/display";
import { plural } from "@/lib/utils";

// inci-doc SprintHeader / StartSprintForm / FinishSprintButton karşılıkları (sprint başlatma burada bir düğme). Sprint bir
// dosyadır (`sprints/sprint-N.md`); başlatmak onu açar, bitirmek `closed` tarihini yazar.

const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toLocaleDateString("sv-SE");

function remaining(end: string | null): string | null {
  if (!end) return null;
  const d = Math.round((new Date(`${end}T00:00:00`).getTime() - new Date(isoDay(Date.now()) + "T00:00:00").getTime()) / DAY);
  if (d > 0) return `${d} ${plural(d, "day")} left`;
  if (d === 0) return "ends today";
  return `${-d} ${plural(-d, "day")} overdue`;
}

/** "Sprint 3 — ad · 4 gün kaldı · 5/12 iş" + Sprinti bitir. */
export function SprintHeader({ sprint, tasks, cfg, onOpen }: { sprint: DocMeta; tasks: DocMeta[]; cfg: Config; onOpen: () => void }) {
  const done = tasks.filter((t) => !isOpen(cfg, t)).length;
  const parts = [remaining(sprint.end), `${done}/${tasks.length} ${plural(tasks.length, "task")}`].filter(Boolean);
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-muted-foreground">
        <button className="hover:text-foreground hover:underline" onClick={onOpen}>
          {sprintLabel(sprint)}
        </button>
        {parts.length > 0 && ` · ${parts.join(" · ")}`}
      </span>
      <FinishSprintButton sprint={sprint} openCount={tasks.length - done} doneCount={done} />
    </div>
  );
}

function FinishSprintButton({ sprint, openCount, doneCount }: { sprint: DocMeta; openCount: number; doneCount: number }) {
  const finish = useFinishSprint();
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
            {doneCount} completed {plural(doneCount, "task")} {doneCount === 1 ? "stays" : "stay"} in the sprint and {doneCount === 1 ? "moves" : "move"} to the archive. {openCount} unfinished {plural(openCount, "task")} {openCount === 1 ? "returns" : "return"} to the backlog and {openCount === 1 ? "is" : "are"} recorded in the sprint file as carried over.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => finish.mutate()}>Finish sprint</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Açık sprint yokken Board başlığındaki ikincil düğme: sprint isteğe bağlıdır, Board onsuz da çalışır. */
export function StartSprintButton({ next }: { next: number }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [end, setEnd] = useState<Date | undefined>(new Date(Date.now() + 14 * DAY));
  const start = useStartSprint();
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
