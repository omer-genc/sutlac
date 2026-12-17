import type { DocMeta } from "@/api/client";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { sprintLabel } from "@/lib/display";

/** Sprintin hangi sprintlerden sonra geldiği (`after: [1, 2]`); birden çok seçilebilir. */
export function SprintOrderPicker({ sprints, value, onChange }: { sprints: DocMeta[]; value: string[]; onChange: (next: string[]) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="sm" className="min-w-0 font-normal" disabled={!sprints.length && !value.length} />}>
        <span className="truncate">{value.length ? value.map((n) => `Sprint ${n}`).join(", ") : "—"}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto max-w-72">
        {sprints.map((s) => {
          const n = String(s.num);
          return (
            <DropdownMenuCheckboxItem
              key={n}
              checked={value.includes(n)}
              closeOnClick={false}
              onCheckedChange={(on) => onChange(on ? [...value, n].sort((a, b) => Number(a) - Number(b)) : value.filter((x) => x !== n))}
            >
              {sprintLabel(s)}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
