import { ArrowRight } from "@phosphor-icons/react";
import type { DocMeta } from "@/api/client";
import { useMoveTasks } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { sprintLabel } from "@/lib/display";
import { SprintBadge } from "./SprintControls";

/** İşleri aktif ya da planlanan bir sprinte, `backlog` verilirse backlog'a da taşıyan menü. */
export function MoveTasks({
  tasks,
  targets,
  backlog,
  onMoved,
  label,
  ...button
}: {
  tasks: DocMeta[];
  targets: DocMeta[];
  backlog?: boolean;
  onMoved?: () => void;
  label: string;
} & Pick<React.ComponentProps<typeof Button>, "variant" | "className">) {
  const move = useMoveTasks();
  const to = (num: number | null) => move.mutate({ tasks: tasks.map((t) => t.ref!), to: num }, { onSuccess: onMoved });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" disabled={!tasks.length || move.isPending} {...button} />}>
        <ArrowRight /> {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto max-w-80">
        {targets.map((s) => (
          <DropdownMenuItem key={s.path} onClick={() => to(s.num)}>
            <span className="truncate">{sprintLabel(s)}</span>
            <SprintBadge sprint={s} />
          </DropdownMenuItem>
        ))}
        {backlog && <DropdownMenuItem onClick={() => to(null)}>Backlog</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
