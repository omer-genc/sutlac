# Sprints

Sprints are optional. Without an active sprint the Board shows every open task in its status column, and a task that is closed stays there for 7 days before it moves to the archive; nothing else is needed to use the Board. Start a sprint when you want to plan a period: the Board then shows only the tasks pulled into it and the rest wait in the backlog.

Each sprint is an md file in this folder: `sprint-1.md`, `sprint-2.md`... A sprint is in one of three states:

| `status` | What |
| --- | --- |
| `planned` | A future sprint. There can be any number of them, also while another sprint is active. It takes tasks right away and has its own board. It never starts by itself |
| `active` | The sprint being worked on. At most one |
| `closed` | A finished sprint; `closed` holds the date |

In a file without a `status` line (written before planned sprints existed) the state follows from `closed`: empty means active, a date means closed.

```md
---
name: Payment flow       # optional; displayed name "Sprint 3 — Payment flow"
status: planned          # planned | active | closed
priority: high           # optional, {{DOCS}}/config.json > priorities; orders the planned sprints
after: [2]               # optional: the sprints that should be finished first
start: 2026-01-15        # planned start; becomes the real date when the sprint starts
end: 2026-01-29          # target end
closed:                  # closing date
---

## Goal
What we want to finish in this sprint.

## Carried over
- {{PREFIX}}-120 Title of the carried-over task
```

In the UI (`bunx sutlac`): "Plan sprint" on the Sprints page, "Start sprint" and "Finish sprint" on the Board. From the command line:

```bash
bunx sutlac sprint                                          # active, planned (in the order they will start), closed
bunx sutlac sprint plan "Go live" --priority high --after 2 # a future sprint (--start <date>, --end <date>)
bunx sutlac sprint set 3 priority low                       # name, priority, after <1,2|none>, start, end
bunx sutlac sprint add 3 {{PREFIX}}-12 {{PREFIX}}-15                    # move tasks into a sprint; `none` for the backlog
bunx sutlac sprint start 3                                  # start a planned sprint
bunx sutlac sprint finish --to 3                            # finish the active sprint; without --to unfinished tasks return to the backlog
```

## Rules

- A task is tied to a sprint by `sprint: N` in the frontmatter of `{{DOCS}}/tasks/{{PREFIX}}-N.md`; the sprint can be the active one or a planned one. If the field is empty, the task is in the backlog.
- With a sprint active, the Board shows that sprint's tasks; the selector on the Board opens the board of any other sprint. Backlog = open tasks that are in neither the active sprint nor a planned one.
- A task in a planned sprint is not offered as work: `bunx sutlac list --ready` leaves it out until its sprint starts (`--sprint N` shows it).
- Only the user starts and finishes a sprint. A planned sprint starts after the active one is finished; if a sprint in its `after` is unfinished, starting it needs a confirmation (`--force` on the command line).
- Planned sprints are ordered by `after` first, then by `priority`, then by number.
- When a sprint ends, finished tasks stay in the sprint with `sprint: N` and move to the archive; unfinished ones return to the backlog or move to the planned sprint that was chosen, and they are written to the sprint file under `## Carried over`.
- The archive is computed, no file is moved: a task in a closed status is in the archive if it has no sprint or its sprint is closed. While no sprint is active, a closed task with no sprint is shown on the Board for 7 days after its `closed` date and is in the archive after that.
- When a sprint is finished and the next one is not started, the Board does not empty: it goes back to showing every open task, planned ones included.
