# sütlaç

Turns the `docs/` folder in your repo into an issue tracker: every task, sprint and decision is a markdown file. Sütlaç adds a local UI (board, backlog, optional sprints, docs tree), a CLI and Claude Code skills on top of that folder. No external service, no MCP.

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
| `sutlac list` | Open tasks, one per line (`--all`, `--tag`, `--json`) |
| `sutlac next` | Next task number |
| `sutlac brief` | A few lines for the start of a session: active sprint, started tasks, how many are waiting. The session-start hook prints it |
| `sutlac set` | Writes one field of a task: `sutlac set KES-12 status in-progress`. Fields: `status`, `priority`, `sprint` (`<n>` or `none`), `tags` (`a,b` or `none`). Values are checked against `config.json`; a closed status fills in the `closed` date |
| `sutlac comment` | Appends a comment to a task under a date-time heading: `sutlac comment KES-12 "text"`, or the text on stdin |
| `sutlac check` | Verifies that paths and image links mentioned in your docs exist in the repo. In a monorepo, a folder with its own `CLAUDE.md` is a sub-project: a relative path such as `src/x.ts` resolves against the sub-project the doc belongs to or is talking about. Paths into git-ignored folders are skipped; list intentional exceptions in `docs/.checkignore`. Also checks that task and sprint files are well-formed: `status`, `priority` and `tags` are values from `config.json`, the `closed` date agrees with the status, `id` matches the file name, `sprint` points at an existing sprint, at most one sprint is open, a task that is `in-progress` or `review` has a numbered `## Acceptance` item, and the comments section is the last one |
| `sutlac skills` | Copies the skills and hooks into `.claude/` (`--no-hooks`, `--to`) |

### Skills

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
| `task-close` | Close with evidence (`done` or `review`) and update decision and knowledge docs |

Upgrading from 0.1.x: the skills were renamed (`is-ac` → `task-open`, `is-baslat` → `task-start`, `is-dagit` → `task-dispatch`, `is-yap` → `task-work`, `is-topla` → `task-collect`, `is-kapat` → `task-close`) and the sub-session report moved to `.worktree/report.md`. If you copied the skills with `sutlac skills`, delete the old `.claude/skills/is-*` folders after copying again.

### Hooks

Both ways of installing bring two hooks:

- **Session start.** In the main checkout the session is told, in under twenty lines, that the repo tracks its work with sütlaç: the active sprint, the tasks already started (`in-progress`, `review`, `blocked`), how many are waiting, and which skill to use to open, start and close a task. So the tracker is used even when you forget to type `/task-start`. The summary comes from `sutlac brief` and needs Bun; without Bun (or without the package, when the hooks were copied) only the skill lines are printed. In a worktree the session is told it is a sub-session and the project's `scripts/worktree-setup.sh` runs. A repo without `docs/config.json` gets nothing.
- **Docs guard.** A worktree session cannot write to `docs/` or the root `CLAUDE.md`; task status, comments and new tasks belong to the main session. It runs on Bun and needs nothing else installed (no `jq`). If Bun is not on the `PATH` the guard cannot run: the hook says so on stderr instead of staying silent, and the session-start hook tells the sub-session that the guard is off.

The skills assume nothing project-specific; they read the check command, commit style and parallel-work rules from the target repo's root `CLAUDE.md`. If the target repo has a `scripts/worktree-setup.sh`, it runs at the start of every worktree session (copying env files, picking ports and similar setup belongs there). The target repo's `.gitignore` should contain `.worktree/`.

> **Compatibility.** Files written before 0.3 with Turkish section headings (`## Yorumlar`, `## Devredilenler`, `- **Durum:**` …) are still read, and an existing `## Yorumlar` heading is kept when comments are added.

## Releasing

```bash
cd packages/sutlac && npm publish --access public     # prepublishOnly: typecheck + test + build
```

The plugin installs from the git repo, not from npm; bump the version in `packages/sutlac/package.json` and `packages/sutlac/.claude-plugin/plugin.json` together.
