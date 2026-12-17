import { Plus } from "@phosphor-icons/react";
import { useState } from "react";
import type { Config, DocMeta } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dot, PriorityBadge, TagBadges, StatusIcon, tagOf } from "@/lib/display";
import { sortTasks } from "@/lib/filter";
import { plural } from "@/lib/utils";
import { Meta } from "./ListView";
import { MoveTasks } from "./MoveTasks";

// inci-doc BacklogPage: hiçbir açık sprintte olmayan açık işler, etikete göre gruplu. Seçilenler
// aktif ya da planlanan bir sprinte taşınır (`sprint: N`). Aktif ve planlanan sprint
// yokken sayfa yalnız listedir: seçim kutuları ve sprinte ekleme eylemleri görünmez.

export function BacklogPage({
  cfg,
  list,
  targets,
  onOpen,
  onNew,
}: {
  cfg: Config;
  list: DocMeta[];
  /** İşlerin taşınabileceği sprintler: aktif, sonra planlananlar */
  targets: DocMeta[];
  onOpen: (path: string) => void;
  onNew: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const sorted = sortTasks(cfg, "priority", list);

  // Birden çok etiketi olan iş her etiketinin grubunda görünür; seçim yola bağlı olduğu
  // için gruplardan birinde işaretlemek hepsinde işaretler, sprinte bir kez alınır.
  const tagsOf = (d: DocMeta) => (d.tags.length ? d.tags : ["—"]);
  const keys = [...new Set([...cfg.tags.map((p) => p.id), ...sorted.flatMap(tagsOf)])];
  const groups = keys.map((k) => ({ key: k, rows: sorted.filter((d) => tagsOf(d).includes(k)) })).filter((g) => g.rows.length);
  const chosen = list.filter((d) => selected.has(d.path));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
        <Button size="sm" variant="outline" onClick={onNew}>
          <Plus /> New task
        </Button>
        {targets.length > 0 && <MoveTasks className="ml-auto" tasks={chosen} targets={targets} onMoved={() => setSelected(new Set())} label={`Add selected to sprint (${chosen.length})`} />}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {groups.length === 0 && <p className="py-16 text-center text-sm text-muted-foreground">Backlog is empty.</p>}
        {groups.map(({ key, rows }) => (
          <section key={key} className="mb-6">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <Dot color={tagOf(cfg, key).color} />
              {key === "—" ? "Untagged" : tagOf(cfg, key).label}
              <span className="text-xs font-normal text-muted-foreground">{rows.length} {plural(rows.length, "task")}</span>
            </h3>
            <div className="flex flex-col divide-y rounded-lg border">
              {rows.map((d) => (
                <div key={`${key}:${d.path}`} className="group flex items-center gap-3 px-3 py-2 text-sm">
                  {targets.length > 0 && (
                    <Checkbox
                      checked={selected.has(d.path)}
                      onCheckedChange={(v) =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          v === true ? next.add(d.path) : next.delete(d.path);
                          return next;
                        })
                      }
                    />
                  )}
                  <StatusIcon cfg={cfg} status={d.status} />
                  <span className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">{d.ref}</span>
                  <button type="button" onClick={() => onOpen(d.path)} className="min-w-0 flex-1 truncate text-left hover:underline">
                    {d.title}
                  </button>
                  <span className="hidden items-center gap-1.5 sm:flex">
                    <Meta d={d} />
                    <PriorityBadge cfg={cfg} priority={d.priority} />
                    <TagBadges cfg={cfg} tags={d.tags.filter((p) => p !== key)} />
                  </span>
                  {targets.length > 0 && (
                    <MoveTasks variant="ghost" className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100" tasks={[d]} targets={targets} label="Add to sprint" />
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
