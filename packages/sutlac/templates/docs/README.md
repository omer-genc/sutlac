# Docs

This folder is a file-based issue tracker ([sutlac](https://www.npmjs.com/package/sutlac)): **tasks** (work to do) and **docs** (knowledge, decisions) are separate, and sprints are files too. There is no external tool; everything is md files in the repo.

| Where | What |
| --- | --- |
| `tasks/` | **Tasks**: `{{PREFIX}}-1.md`, `{{PREFIX}}-2.md`... A file's location never changes (see `tasks/README.md`) |
| `sprints/` | **Sprints** (optional): `sprint-1.md`... Planned, active or closed; dates, goal, what was carried over at close (see `sprints/README.md`) |
| `knowledge/` | Doc: lasting shared knowledge (flows, environments, pitfalls) |
| `decisions/` | Doc: decisions made, in the form `0001-short-title.md`: context, decision, consequences |
| `images/` | Images used in the docs, in a single folder, named `<id>.<ext>` (see "Images" below) |
| `config.json` | UI name (`title`), task prefix (`prefix`: `{{PREFIX}}` → `{{PREFIX}}-12`), tags, statuses, priorities and the custom fields that can be added to tasks |

Every `.md` outside `tasks/` and `sprints/` is a doc; creating a new folder adds a new section to the doc tree.

## UI

`bunx sutlac` (default port 4400; `--port`, `--no-open`, `--dir <folder>`). If no folder is given, the first `docs/config.json` found going upward from the working folder is opened. `prefix` and `title` don't appear in Settings; they are changed in `config.json`. If the prefix changes, existing task files must be renamed by hand. Every change is written straight to the md file; when a file changes elsewhere, the page refreshes itself.

| Page | What |
| --- | --- |
| Board | Tasks in status columns; dragging a card writes `status`. Without an active sprint: every open task, plus tasks closed in the last 7 days. With an active sprint: that sprint's tasks only. The selector opens the board of any other sprint, planned or closed |
| Backlog | Open tasks in neither the active sprint nor a planned one (without sprints: every open task, as a list); "Add to sprint" moves them into the active or a planned sprint (`sprint: N`) |
| All tasks | Every task, with status/tag/priority filters |
| Sprints | The sprint list: active, planned in the order they will start, closed. "Plan sprint" adds a future sprint; its page edits name, priority, order (`after`) and dates, moves tasks to another sprint and starts it |
| Archive | Closed tasks that have no sprint or whose sprint is closed (the file isn't moved, it is computed). Without an active sprint, a closed task with no sprint stays on the Board for 7 days first |
| Docs | Folder tree on the left, page on the right |
| Settings | `config.json` editor |

Task and doc text is edited in the editor; on save, unchanged paragraphs, lists and tables stay as they are in the file, and only the edited block is rewritten. The "Source" button opens the whole file as plain text. Comments are written to the `## Comments` section at the end of the file (format: `tasks/README.md`).

## Command line

```bash
bunx sutlac list          # open tasks, one task per line (--all, --tag <tag>, --sprint <n|none>, --ready, --json)
bunx sutlac next          # the next task number
bunx sutlac set {{PREFIX}}-12 status in-progress    # one field: status, priority, sprint <n|none>, tags <a,b|none>, after <{{PREFIX}}-3,{{PREFIX}}-5|none>
bunx sutlac comment {{PREFIX}}-12 "text"            # a comment at the end of the task (or the text on stdin)
bunx sutlac sprint        # the sprints; plan, set, add, start, finish: see `sprints/README.md`
bunx sutlac check         # paths and image links in the docs exist in the repo; task and sprint files are well-formed
```

## Images

All images sit in a single folder, under `images/`; there is no folder per doc, and a file is named by its id, not its original name: the id is the first 16 hex digits of the content's SHA-256 digest (`images/3f9a0c1d2e4b5a67.png`), and the same image added twice becomes a single file. The accepted types are PNG, JPEG, WebP and GIF (no SVG, because it can carry script), and the limit is 5 MB. A doc links to an image with standard markdown and a relative path: `![](../images/<id>.png)` inside `tasks/{{PREFIX}}-12.md`; this way the file also shows on GitHub and in plain text. In the UI, pasting or dragging and dropping an image into the editor or a comment writes the file to `images/` and inserts the link; the same name and path rule applies when adding by hand. An image that no longer has a link is not deleted automatically. `bunx sutlac check` catches broken image links.

## Check

`bunx sutlac check` fails when a path or image link in the docs does not exist in the repo, and when a task or sprint file is malformed: a `status`, `priority` or tag that is not in `config.json`, a closed status without a `closed` date (or an open one with it), an `id` that does not match the file name, a `sprint` that does not exist, more than one active sprint, a sprint whose `status`, `priority` or `after` is not valid, a task that is `in-progress`, `ready-for-test` or `in-test` without a numbered `## Acceptance` item, or a `## ` section after the comments. Run it before closing a task.
