# sütlaç

Turns the `docs/` folder in your repo into an issue tracker: every task, sprint and decision is a markdown file. Sütlaç adds a local UI (board, backlog, optional sprints, docs tree), a CLI and skills for Claude Code and Codex on top of that folder. No external service, no MCP.

## This repo

| Path | What |
| --- | --- |
| `packages/sutlac` | The package: CLI and server (`src/`), UI (React, bundled into `dist/` by `bun run build`), skills (`skills/`), hooks (`hooks/`), `sutlac init` templates (`templates/`). The same folder is the root of the Claude Code plugin (`.claude-plugin/plugin.json`) |
| `apps/site` | Landing site at https://sutlac.omergenc.net: plain HTML + CSS, static output via `bun build`, deployed to Cloudflare Workers static assets with `bun --filter @sutlac/site deploy` |
| `.claude-plugin/marketplace.json` | Makes this repo a plugin marketplace; the plugin points at `packages/sutlac` |
| `docs/` | This repo's own tasks (prefix `SUT`); the package is used on itself |

```bash
bun install
bun run docs          # UI against this repo's docs/ folder (dev mode, HMR)
bun run dev:site      # site on :4500
bun run check         # doc paths + typecheck + tests
bun run build         # package UI and site
```

## Using it in another repo

```bash
bun add -d sutlac
bunx sutlac init --prefix KES --title "Project Docs"   # docs/ skeleton
bunx sutlac                                            # UI on :4400
```

The package has no runtime dependencies; it only needs [Bun](https://bun.sh). To try an unpublished build locally: `bun add -d /absolute/path/to/sutlac/packages/sutlac` (run `bun run build` there first).

| Command | What it does |
| --- | --- |
| `sutlac` | Opens the UI (`--port`, `--no-open`, `--dir <docs>`) |
| `sutlac init` | Creates the `docs/` skeleton (`--prefix`, `--title`, `--dir`) |
| `sutlac list` | Open tasks, one per line (`--all`, `--tag`, `--sprint`, `--json`). The last column lists the open tasks each one waits for (its `after` field); `--ready` lists available development and test tasks without open prerequisites; a task in a planned sprint is left out until its sprint starts |
| `sutlac next` | Next task number |
| `sutlac brief` | A few lines for the start of a session: active and planned sprints, started tasks, how many are waiting. The session-start hook prints it |
| `sutlac set` | Writes one field of a task: `sutlac set KES-12 status in-progress`. Fields: `status`, `priority`, `sprint` (`<n>` or `none`), `tags` (`a,b` or `none`), `after` (`KES-3,KES-5` or `none`: the tasks that must be finished first). Values are checked against `config.json`; a closed status fills in the `closed` date |
| `sutlac sprint` | Lists the sprints: active, planned in the order they will start, closed. `sprint plan "Name"` adds a future sprint (`--priority`, `--after 1,2`, `--start`, `--end`), `sprint set <n> <field> <value>` edits one, `sprint add <n\|none> <tasks>` moves tasks, `sprint start <n>` starts a planned sprint, `sprint finish --to <n>` closes the active one and moves unfinished tasks to a planned sprint (without `--to`: to the backlog) |
| `sutlac comment` | Appends a comment to a task under a date-time heading: `sutlac comment KES-12 "text"`, or the text on stdin |
| `sutlac check` | Verifies that paths and image links mentioned in your docs exist in the repo. In a monorepo, a folder with its own `CLAUDE.md` is a sub-project: a relative path such as `src/x.ts` resolves against the sub-project the doc belongs to or is talking about. Paths into git-ignored folders are skipped; list intentional exceptions in `docs/.checkignore`. Also checks that task and sprint files are well-formed: `status`, `priority` and `tags` are values from `config.json`, the `closed` date agrees with the status, `id` matches the file name, `sprint` points at an existing sprint, at most one sprint is active, a sprint's `status`, `priority` and `after` are valid, a task that is `in-progress`, `ready-for-test` or `in-test` has a numbered `## Acceptance` item, `after` lists existing tasks and forms no cycle, and the comments section is the last one |
| `sutlac skills` | Installs Claude Code by default. Choose `--agent codex` or `--agent both`. Use `--no-hooks` to skip hooks or `--to` for a custom Claude directory. |

### Development and testing

Default flow: `todo` → `in-progress` → `ready-for-test` → `in-test` → `done`. Use `blocked` for impediments. Only claim available tasks with no open prerequisites. Review and test together. On failure, comment with reproduction steps and evidence before returning the task to `todo`. If verification is incomplete, record what remains and release it to `ready-for-test`.

Use `bunx sutlac list --ready --stage dev` or `bunx sutlac list --ready --stage test` to select a queue. Use task-start to claim either kind of work and task-close to report the outcome. Active work belongs to its current session.

### Planning sprints ahead

Sprints are optional. A sprint is `planned`, `active` or `closed`; only one is active at a time and any number can be planned while it runs. Planned sprints take tasks right away, have their own board, and are ordered by what they come `after`, then by priority. Nothing starts by itself: finish the active sprint (its unfinished tasks go to the backlog or to a planned sprint you pick), then start the next one, from the UI or with `sutlac sprint`.

Sprint files written before this need no change: without a `status` line, a sprint with an empty `closed` is the active one. Update sutlac everywhere the repo is used before planning a sprint, since an older version reads a planned sprint as a second open one.

### Upgrade an existing project

From the project root, preview the plan and then apply it:

```bash
bunx sutlac@latest upgrade --dry-run
bunx sutlac@latest upgrade
```

The running CLI version is the upgrade target. The command updates a declared sutlac dependency with the project's package manager (Bun by default), migrates the old review queue and task frontmatter, refreshes `sprints/README.md` if you never edited it, refreshes copied skills and runs `sutlac check`. Keep a clean working tree so you can inspect the changes. A failed final check reports problems without rolling back edits.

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


### Claude Code skills

Two ways to install them; don't use both (the skills would show up twice):

1. **Plugin** (recommended: one place to update, hooks come along). Skills are named `/sutlac:task-open` and so on:

   ```
   /plugin marketplace add omer-genc/sutlac
   /plugin install sutlac@sutlac
   ```

2. **Copy** (checked into your repo, editable per project; `/task-open`):

   ```bash
   bunx sutlac skills    # .claude/skills/, .claude/hooks/sutlac/, .claude/settings.json
   ```

| Skill | When |
| --- | --- |
| `task-open` | Open a task: searches existing tasks first and writes observable acceptance criteria |
| `task-start` | Start of a session: summarises open tasks and moves the chosen one to `in-progress` |
| `task-dispatch` | Hand out tasks that don't overlap to separate worktree sessions |
| `task-work` | In a sub-session: do one task and write `.worktree/report.md` |
| `task-collect` | Review the sub-session's branch, merge it with approval, file its findings as tasks |
| `task-close` | Close with evidence (`done` or `ready-for-test`) and update decision and knowledge docs |

Upgrading to 0.4: if you copied the skills with `sutlac skills`, run it again. The skills now use `sutlac set` and `sutlac comment`, and the docs guard hook has a second file (`guard-docs.ts`) that must sit next to `guard-docs.sh`. Sprints became optional: without an open sprint the Board shows every open task.

Upgrading from 0.1.x: the skills were renamed (`is-ac` → `task-open`, `is-baslat` → `task-start`, `is-dagit` → `task-dispatch`, `is-yap` → `task-work`, `is-topla` → `task-collect`, `is-kapat` → `task-close`) and the sub-session report moved to `.worktree/report.md`. If you copied the skills with `sutlac skills`, delete the old `.claude/skills/is-*` folders after copying again.

### What a project can change

The skills hold two kinds of rules, and each skill's Rules section says which is which.

**Defaults.** How the work is developed is yours to decide. Write it in your repo's root `CLAUDE.md` and the skills follow that instead; where `CLAUDE.md` says nothing, the default applies.

| Default | Example of a line in `CLAUDE.md` that changes it |
| --- | --- |
| A sub-session's branch reaches main by a rebase and a fast-forward, after you approve | "Branches are merged through pull requests; never merge locally." |
| Commits are shown and approved first; nothing is pushed | "Commit without asking once the checks are green." |
| A big task gets a sub-agent's critique before it is opened or closed | "Do not run critique agents." |
| A sub-session runs on the model a tier cheaper than the main session's | "Sub-sessions use the same model as the main session." |
| A change another area needs is adapted in the same task | "Open a separate task for every other app that is affected." |
| A task you did not ask for is shown before it is opened | "Open tasks for findings without asking." |
| The design comment follows the skill's template | Your own template |

**Record rules.** These keep the task record trustworthy and cannot be switched off:

- No task is opened without searching the existing ones.
- No Acceptance item is marked without evidence; an item that could not be tried leaves the task in `ready-for-test`.
- The file format is kept: the body is the definition, a comment is the record of what happened, the comments section is last.
- A sub-session does not write to `docs/` or the root `CLAUDE.md`.

### Hooks

Both ways of installing bring two hooks:

- **Session start.** In the main checkout the session is told, in under twenty lines, that the repo tracks its work with sütlaç: the active sprint, the tasks already started (`in-progress`, `in-test`, `blocked`), the test queue, how many are waiting, and which skill to use to open, start and close a task. So the tracker is used even when you forget to type `/task-start`. The summary comes from `sutlac brief` and needs Bun; without Bun (or without the package, when the hooks were copied) only the skill lines are printed. In a worktree the session is told it is a sub-session and the project's `scripts/worktree-setup.sh` runs. A repo without `docs/config.json` gets nothing.
- **Docs guard.** A worktree session cannot write to `docs/` or the root `CLAUDE.md`; task status, comments and new tasks belong to the main session. It runs on Bun and needs nothing else installed (no `jq`). If Bun is not on the `PATH` the guard cannot run: the hook says so on stderr instead of staying silent, and the session-start hook tells the sub-session that the guard is off.

The skills assume nothing project-specific; they read the check command, commit style and parallel-work rules from the target repo's root `CLAUDE.md`. If the target repo has a `scripts/worktree-setup.sh`, it runs at the start of every worktree session (copying env files, picking ports and similar setup belongs there). The target repo's `.gitignore` should contain `.worktree/`.

> **Compatibility.** Files written before 0.3 with Turkish section headings (`## Yorumlar`, `## Devredilenler`, `- **Durum:**` …) are still read, and an existing `## Yorumlar` heading is kept when comments are added.

## Releasing

```bash
cd packages/sutlac && npm publish --access public     # prepublishOnly: typecheck + test + build
```

The plugin installs from the git repo, not from npm; bump the version in `packages/sutlac/package.json` and `packages/sutlac/.claude-plugin/plugin.json` together.
