# sütlaç

Turns the `docs/` folder in your repo into an issue tracker: every task, sprint and decision is a markdown file. A local UI (board, backlog, sprints, docs tree), a CLI and skills for Claude Code and Codex. No runtime dependencies; it only needs [Bun](https://bun.sh).

```bash
bun add -d sutlac
bunx sutlac init --prefix KES --title "Project Docs"   # docs/ skeleton
bunx sutlac                                            # UI on :4400
```

| Command | What it does |
| --- | --- |
| `sutlac` | Opens the UI (`--port`, `--no-open`, `--dir <docs>`) |
| `sutlac init` | Creates the `docs/` skeleton (`--prefix`, `--title`, `--dir`) |
| `sutlac list` | Open tasks, one per line (`--all`, `--tag`, `--json`). The last column lists the open tasks each one waits for (its `after` field); `--ready` lists available development and test tasks without open prerequisites |
| `sutlac next` | Next task number |
| `sutlac brief` | A few lines for the start of a session: active and planned sprints, started tasks, how many are waiting. The session-start hook prints it |
| `sutlac set` | Writes one field of a task: `sutlac set KES-12 status in-progress`. Fields: `status`, `priority`, `sprint` (`<n>` or `none`), `tags` (`a,b` or `none`), `after` (`KES-3,KES-5` or `none`: the tasks that must be finished first). Values are checked against `config.json`; a closed status fills in the `closed` date |
| `sutlac sprint` | Lists the sprints: active, planned in the order they will start, closed. `sprint plan "Name"` adds a future sprint (`--priority`, `--after 1,2`, `--start`, `--end`), `sprint set <n> <field> <value>` edits one, `sprint add <n\|none> <tasks>` moves tasks, `sprint start <n>` starts a planned sprint, `sprint finish --to <n>` closes the active one and moves unfinished tasks to a planned sprint (without `--to`: to the backlog) |
| `sutlac comment` | Appends a comment to a task under a date-time heading: `sutlac comment KES-12 "text"`, or the text on stdin |
| `sutlac check` | Verifies that paths and image links mentioned in your docs exist in the repo, and that task and sprint files are well-formed (valid values, dates, sections) |
| `sutlac skills` | Installs Claude Code by default. Choose `--agent codex` or `--agent both`. Use `--no-hooks` to skip hooks or `--to` for a custom Claude directory. |

### Development and testing

Default flow: `todo` → `in-progress` → `ready-for-test` → `in-test` → `done`. Use `blocked` for impediments. Only claim available tasks with no open prerequisites. Review and test together. On failure, comment with reproduction steps and evidence before returning the task to `todo`. If verification is incomplete, record what remains and release it to `ready-for-test`.

Use `bunx sutlac list --ready --stage dev` or `bunx sutlac list --ready --stage test` to select a queue. Use task-start to claim either kind of work and task-close to report the outcome. Active work belongs to its current session.

### Upgrade an existing project

From the project root, preview the plan and then apply it:

```bash
bunx sutlac@latest upgrade --dry-run
bunx sutlac@latest upgrade
```

The running CLI version is the upgrade target. The command updates a declared sutlac dependency with the project's package manager (Bun by default), migrates the old review queue and task frontmatter, refreshes copied skills and runs `sutlac check`. Keep a clean working tree so you can inspect the changes. A failed final check reports problems without rolling back edits.

- Use `--agent both` to install both integrations, or `--agent claude` or `--agent codex` for just one. By default only existing copies are refreshed. Skill files are regenerated. Settings and unrelated hooks are retained. Update marketplace plugins separately.
- Use `--skip-package` for a linked dependency or a workspace managed elsewhere. Projects without a direct dependency keep their package setup.
- Use `--dry-run` to preview without changing project files. If both review and ready-for-test exist, resolve the mapping first.

### Codex and Claude Code together

From the Git root after initialization, run **one** of these commands:

```bash
bunx sutlac skills --agent both    # install both into the project
bunx sutlac skills --agent codex   # Codex only, including when Claude already uses the plugin
```

Codex reads the six skills in `.agents/skills/`. Review the commands in `.codex/hooks.json`, trust the project and approve the hooks in Codex if prompted. Start a fresh session. Bun and Git must be on PATH. SessionStart prints the brief. In linked worktrees, PreToolUse checks apply_patch paths and common Bash writes to docs and root instruction files. This is a best-effort check. With hooks disabled, run `bunx sutlac brief` manually. Codex workers follow project setup instructions manually.

Use `$task-open`, `$task-start PREFIX-N`, `$task-dispatch`, `$task-work`, `$task-collect` and `$task-close PREFIX-N` in Codex. Put project conventions in AGENTS.md or reference a shared guide from both instruction files. The installer leaves both instruction files alone.

Use one coordinator for shared task edits. Before switching from Claude to Codex, have Claude leave a progress comment and stop editing the task. Ask Codex to resume the same ID. For simultaneous work, assign distinct tasks in separate worktrees and collect reports in the main checkout. There is no cross-session lock.


The skills (`task-open`, `task-start`, `task-dispatch`, `task-work`, `task-collect`, `task-close`) cover a task's whole life: open, start, hand out to parallel worktree sessions, do, collect, close with evidence. They also install as a Claude Code plugin:

```
/plugin marketplace add omer-genc/sutlac
/plugin install sutlac@sutlac
```

Files written before 0.3 with Turkish section headings (`## Yorumlar`, `## Devredilenler`, `- **Durum:**` …) are still read, and an existing `## Yorumlar` heading is kept when comments are added.

More: https://sutlac.omergenc.net · https://github.com/omer-genc/sutlac
