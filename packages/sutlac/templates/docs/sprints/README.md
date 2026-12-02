# Sprints

Sprints are optional. Without an open sprint the Board shows every open task in its status column, and a task that is closed stays there for 7 days before it moves to the archive; nothing else is needed to use the Board. Start a sprint when you want to plan a period: the Board then shows only the tasks pulled into it and the rest wait in the backlog.

Each sprint is an md file in this folder: `sprint-1.md`, `sprint-2.md`... At most one sprint is open at a time (`closed` empty). Sprints are started ("Start sprint" on the Board) and finished in the UI (`bunx sutlac`); they can also be written by hand.

```md
---
name: Payment flow       # optional; displayed name "Sprint 3 — Payment flow"
start: 2026-01-15
end: 2026-01-29          # target end
closed:                  # closing date; if empty, the active sprint
---

## Goal
What we want to finish in this sprint.

## Carried over
- {{PREFIX}}-120 Title of the carried-over task
```

## Rules

- A task is tied to a sprint by `sprint: N` in the frontmatter of `{{DOCS}}/tasks/{{PREFIX}}-N.md`. If the field is empty, the task is in the backlog.
- With a sprint open, the Board shows only that sprint's tasks. Backlog = open tasks not in the active sprint.
- When a sprint ends, finished tasks stay in the sprint with `sprint: N` and move to the archive; the `sprint` field of unfinished ones is cleared (they return to the backlog) and they are written to the sprint file under `## Carried over`.
- The archive is computed, no file is moved: a task in a closed status is in the archive if it has no sprint or its sprint is closed. While no sprint is open, a closed task with no sprint is shown on the Board for 7 days after its `closed` date and is in the archive after that.
- When the last sprint is finished the Board does not empty: it goes back to showing every open task.
