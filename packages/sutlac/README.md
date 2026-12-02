# sütlaç

Turns the `docs/` folder in your repo into an issue tracker: every task, sprint and decision is a markdown file. A local UI (board, backlog, sprints, docs tree), a CLI and Claude Code skills. No runtime dependencies; it only needs [Bun](https://bun.sh).

```bash
bun add -d sutlac
bunx sutlac init --prefix KES --title "Project Docs"   # docs/ skeleton
bunx sutlac                                            # UI on :4400
```

| Command | What it does |
| --- | --- |
| `sutlac` | Opens the UI (`--port`, `--no-open`, `--dir <docs>`) |
| `sutlac init` | Creates the `docs/` skeleton (`--prefix`, `--title`, `--dir`) |
| `sutlac list` | Open tasks, one per line (`--all`, `--tag`, `--json`). The last column lists the open tasks each one waits for (its `after` field); `--ready` gives only the tasks that are not started and wait for nothing |
| `sutlac next` | Next task number |
| `sutlac brief` | A few lines for the start of a session: active sprint, started tasks, how many are waiting. The session-start hook prints it |
| `sutlac set` | Writes one field of a task: `sutlac set KES-12 status in-progress`. Fields: `status`, `priority`, `sprint` (`<n>` or `none`), `tags` (`a,b` or `none`), `after` (`KES-3,KES-5` or `none`: the tasks that must be finished first). Values are checked against `config.json`; a closed status fills in the `closed` date |
| `sutlac comment` | Appends a comment to a task under a date-time heading: `sutlac comment KES-12 "text"`, or the text on stdin |
| `sutlac check` | Verifies that paths and image links mentioned in your docs exist in the repo, and that task and sprint files are well-formed (valid values, dates, sections) |
| `sutlac skills` | Copies the skills and hooks into `.claude/` (`--no-hooks`, `--to`) |

The skills (`task-open`, `task-start`, `task-dispatch`, `task-work`, `task-collect`, `task-close`) cover a task's whole life: open, start, hand out to parallel worktree sessions, do, collect, close with evidence. They also install as a Claude Code plugin:

```
/plugin marketplace add omer-genc/sutlac
/plugin install sutlac@sutlac
```

Files written before 0.3 with Turkish section headings (`## Yorumlar`, `## Devredilenler`, `- **Durum:**` …) are still read, and an existing `## Yorumlar` heading is kept when comments are added.

More: https://sutlac.omergenc.net · https://github.com/omer-genc/sutlac
