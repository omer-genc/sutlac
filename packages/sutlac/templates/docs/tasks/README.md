# Tasks

Each task is a single md file in this folder: `{{PREFIX}}-1.md`, `{{PREFIX}}-2.md`... The folder is used like a small database; which area a task concerns is written as a tag in the `tags` field (it can stay untagged: `tags: []`), the status is in the `status` field, its sprint is in the `sprint` field. There are no subfolders; a finished or archived task stays in place too, so `{{PREFIX}}-N` links don't break. No file other than tasks sits in this folder (docs go in `knowledge/`, `decisions/`).

## New task

Numbering is a single sequence, not split by tag. The next number:

```bash
bunx sutlac next
```

In code, commits and PRs a task is referred to as `{{PREFIX}}-12`.

## Template

```md
---
id: {{PREFIX}}-12
title: A sentence that describes the behaviour
status: todo          # {{DOCS}}/config.json > statuses
tags: []              # {{DOCS}}/config.json > tags
priority: normal      # {{DOCS}}/config.json > priorities
sprint: 3             # the active sprint or a planned one; empty: backlog (see {{DOCS}}/sprints/README.md)
after:                # tasks that must be finished first: [{{PREFIX}}-3, {{PREFIX}}-5]; empty: none
created: 2026-01-15
closed:
---

## Context
Why it is needed, who asked for it. For a bug, the reproduction steps.

## Acceptance
1. A behaviour claim that can be called true/false without reading the code.

## To-do
- [ ] ...

## Notes
- 2026-01-15: What changed / why it matters / what to do.
```

Valid values (tags, statuses, priorities) and the custom fields that can be added to tasks are in `{{DOCS}}/config.json`; they can also be edited in the UI under Settings. Statuses that count as closed (`closed: true`) require a closing date. A custom field is added to the frontmatter as `key: value`.

## Comments

Comments are in the `## Comments` section at the very end of the file; each comment starts with a `### date time` heading (no author is kept). The UI shows this section separately from the editor. From the command line `bunx sutlac comment <task> "text"` (or the text on stdin) appends one; it can also be added by hand:

```md
## Comments

### 2026-01-15 21:30

Comment text (markdown). It uses no `## ` heading and no line of the form `### <date time>`.
```

`## Notes` is for notices to other areas (the rule below); a comment is free conversation.

## Queries

```bash
bunx sutlac list                                                  # open tasks: task|status|priority|tags|sprint|title|comments|last comment|waits for
bunx sutlac list --ready                                          # available for development or testing (not in a planned sprint)
bunx sutlac list --tag api                                        # a tag's open tasks
bunx sutlac list --sprint 3                                       # a sprint's open tasks (`none`: the backlog)
grep -l '^status: ready-for-test' {{DOCS}}/tasks/{{PREFIX}}-*.md          # waiting to be tried
grep -H '^title:' {{DOCS}}/tasks/{{PREFIX}}-*.md                  # title list
grep -l '^sprint: 3$' {{DOCS}}/tasks/{{PREFIX}}-*.md              # tasks in Sprint 3
```

## Rules

- Before opening a task, existing tasks are searched; if there is a match, no new task is opened and the evidence is added there. `## Context` and `## Acceptance` describe the behaviour in product language; file paths and symbol names go stale and stay in `## Notes` or in a comment. Details: `/task-open`.
- The Acceptance section is a numbered list (not checkboxes); at closing each item is marked with evidence (`/task-close`).
- A note that affects another area (app, package) answers three questions: **what changed**, **why it matters**, **what needs to be done**. "Not affected" is a valid answer; it is written in the note and that is that.
- Order between tasks is written in `after` (`after: [{{PREFIX}}-3]`, or `bunx sutlac set {{PREFIX}}-12 after {{PREFIX}}-3`): this task cannot be tried before those are finished. While one of them is open the task waits: it is marked on the Board and left out of `bunx sutlac list --ready`. When the other task is closed, nothing has to be edited. Use it only for real order; "related" is a `Related: {{PREFIX}}-N` line in the Context. The optional line can be left out of the file.
- Default flow: `todo` → `in-progress` → `ready-for-test` → `in-test` → `done`. Use `blocked` for impediments. Only claim available tasks with no open prerequisites. Review and test together. On failure, comment with reproduction steps and evidence before returning the task to `todo`. If verification is incomplete, record what remains and release it to `ready-for-test`.
- When a task is finished, `status: done` and the `closed` date are written (the UI writes the closing date itself). Lasting knowledge goes to `{{DOCS}}/knowledge/`, a decision made goes to `{{DOCS}}/decisions/`.
