---
name: task-close
description: Use when a task is finished - runs the checks, audits the effect on other areas, moves the task file to done (or to ready-for-test if acceptance still has to be tried in the real environment), writes the closing note as a comment, and updates the decision and knowledge docs. A task number can be given as the argument.
argument-hint: "[PREFIX-N]"
---

# Close the task

> **Prefix and project info.** Below, `PREFIX-N` is a task number; the prefix is in `docs/config.json` > `prefix` (e.g. `KES` → `KES-12`, file `docs/tasks/KES-12.md`). In commands, write the real prefix in place of `PREFIX`. Everything project-specific (the check command, areas/apps, test accounts, the pitfalls of parallel work) is in the root `CLAUDE.md` and in `docs/knowledge/`; this skill reads it from there and does not assume it from memory.
>
> Follow the configured statuses in `docs/config.json`. For legacy projects with only `review` as the test stage, keep that status for pending verification and coordinate testing manually.

> **Record rules and defaults.** This skill holds two kinds of rules. *Record rules* keep the task record trustworthy and hold in every project: no task is opened without a search; no Acceptance item is marked without evidence, and an item that could not be tried leaves the task in `ready-for-test`; the file format is kept (the body is the definition, a comment is the record of what happened, the comments section is last); a sub-session does not write to `docs/` or the root `CLAUDE.md`. Everything about *how the work is developed* is a default: how a branch reaches the main branch, when commits and pushes happen and who approves them, whether a sub-agent critiques a big task, which model a sub-session runs on, where an adaptation for another area is done, the shape of a design comment. Where the root `CLAUDE.md` says otherwise about one of these, follow `CLAUDE.md` and say in one line that you did. Where it says nothing, the default applies as written; a default is not optional. The Rules section at the end says which is which.

Closes a task and makes what was learned permanent. Format and rules: `docs/tasks/README.md`.

## Step 0: Identify the task

Use the supplied task ID or the task claimed by this session. If unclear, ask. Never infer ownership from another active task.

Read the file from top to bottom: `## Context`, `## Acceptance`, `## To-do`, `## Notes` and, if present, `## Comments`. A later comment that contradicts the body (narrowing the scope, changing a criterion) replaces the body.

## Step 1: Verify what was done

**Don't close without evidence.**

```bash
git status --short
git log --oneline -5
```

If the working tree is dirty, ask: will it be committed, or is the task really not finished?

Run the project's check command and **look at the output**. The command is written in the root `CLAUDE.md` (typically a single command that runs typecheck + lint + test together, e.g. `bun run check`); if it isn't, find it in the `package.json` scripts and tell the user which one you ran. In a project with generated files (schema, types, contract), having run the generation command is also part of this step.

If the checks don't pass, don't close the task; state the situation and stop.

## Step 2: Is anything blocking the close

- **Acceptance:** Show evidence for each item: the test that verifies it, command output, request/response or what was seen in the browser. "The code does this" is not evidence. An item that can't be proven is either proven, or changed together with the user, or the reason it couldn't be proven is written in the closing note (with the user's approval), or the task is moved to `ready-for-test` (Step 4). No ticking without evidence. Try the items that have no evidence and can be tried locally now (run the app, send the request, look at the screen; if the project has a skill for this, use it) and write what you saw as evidence.
- **Scope (a default):** If the task changed more than one area or brought a new screen, table or flow, give the task file and the diff to a sub-agent (to the project's critique agent, if it has one): was Acceptance really met, is there a piece left that nobody will use? Show the verdict to the user; if there is a "blocker" finding, don't close before the user decides. If the user accepts the finding and closes anyway, write that in the closing note.
- **To-do:** If there is an unticked checkbox, either satisfy it or remove it together with the user. Don't close with an unmet item.
- **Comments:** If there is an unanswered question in `## Comments` (a question was asked, no answer below it), don't close. If you know the answer, write it as a comment; if you don't, ask the user. Don't answer it out of your own head and move on.

## Step 3: Other areas

In a single-part project this step is skipped. If there is more than one app or package: did the work change something another one uses (an endpoint, a response field, an exported function, a behaviour)? If this check is skipped, the other side silently falls behind.

Gather evidence first, don't guess:

- If types are shared, a typecheck from the root shows the places that break (it already ran in Step 1). Typecheck doesn't see behaviour changes where the type doesn't change; search for the call sites:

  ```bash
  grep -rn "<distinctive fragment of the endpoint or function>" <source folders of the other areas>
  ```

  If the output is empty, that area doesn't use it. Singular/plural and the trailing slash vary in names; search with the distinctive fragment, not the full path.

If an area is affected, **the default is to do the adaptation in the same task.** Show the finding to the user and ask:

```
This change affects mobile: src/hooks/use-order.ts:42 calls this endpoint.
Shall we do the adaptation now, or should I open a separate task?
```

If a separate task is wanted, open it by the rules of `/task-open` (search first; if there is a match, not a new task but a dated line in that task's `## Notes`). What is specific to a notice task:

- `tags` is the target area; the source task goes in the first line: `Source: PREFIX-N`.
- `## Context` answers three questions: **what changed** (what was there before, what is there now; with the real endpoint and field names), **why it matters**, **what should be done**. The `file:line` grep found goes into `## Notes` as a dated line, not into Context; it can go stale.
- `## Acceptance` is the behaviour to be observed in the target area: "Order detail lists the line items with the new `items[]` shape".

If the change doesn't concern another area, say so in one sentence in the closing note.

## Step 4: Record the outcome

Default flow: `todo` → `in-progress` → `ready-for-test` → `in-test` → `done`. Use `blocked` for impediments. Only claim available tasks with no open prerequisites. Review and test together. On failure, comment with reproduction steps and evidence before returning the task to `todo`. If verification is incomplete, record what remains and release it to `ready-for-test`.

- After development checks pass, comment with the changes and how to test, then set ready-for-test. Stop for handoff.
- Only the session that claimed in-test closes a verified task. If a test fails, record the failure before setting todo and stop. For incomplete verification use ready-for-test. Do not mark an unverified item complete.
- If development checks fail, keep the task in-progress while fixing it.

1. Make the completed checkboxes in To-do `- [x]`.
2. Status: `bunx sutlac set PREFIX-N status done` (it writes the `closed` date itself) or `bunx sutlac set PREFIX-N status ready-for-test` (`closed` stays empty).
3. Add the closing note **as a comment**: the body is the definition of the task, the comment is the record of what happened. The command appends it to the `## Comments` section at the very end of the file under a heading with the current time, and creates the section if it doesn't exist:

```bash
bunx sutlac comment PREFIX-N <<'EOF'
**What changed:** ...
EOF
```

The note itself:

```md
**What changed:** two or three sentences; what changed, why this route was chosen. Effect on other areas: none / PREFIX-N opened / adapted in the same task.

**Acceptance:**
1. ✓ `order.service.test.ts` "branch scope" test
2. ✓ `GET /api/v1/orders/123` → 403 (local, branch account)
3. ✗ Push notification: couldn't be tried without a live device; closed with the user's approval.

Commit: `abc1234` feat(...): ...
```

If the direction diverged from the body (the task was solved another way, or the scope narrowed), say that in the note too; the body is not changed.

For a task moved to `ready-for-test` the note has the same format; an item waiting to be tried is marked with `⏳` and how to try it is written: `3. ⏳ Order card: with the demo account, the shipping row shows in the order detail (not tried on a device)`. If the user tries it and drags it to `done` on the board, that is the approval; the UI writes `closed` itself. If the trial turns up a problem, the task goes back to `in-progress` and the finding is added as a comment. If the user asks, `/task-close PREFIX-N` is run again: the `⏳` items are proven, the task becomes `done` and the evidence is added in a second comment.

- The comment text uses no `## ` heading and no line of the form `### <date time>`; the UI splits comments on these headings (the command shrinks them by one level).
- `## Comments` is always the last section. When adding a line to `## Notes`, add it before that.
- If the commands are missing (older package, or the package isn't installed), write by hand: `status` and, for `done`, `closed: <date +%F>` in the frontmatter (get the date from the command, don't make it up); the comment at the end of the file under `## Comments`, with a `### <date '+%F %H:%M'>` heading. No author is kept.

If the task is a notice task being closed because it doesn't concern the other area (its Context has `Source: PREFIX-N` or `### Source`), no code check is needed; the note becomes `**Outcome:** Not affected. <why, in one sentence>`.

A task that is abandoned rather than closed becomes `cancelled`, not `done`; the reason is written in `## Notes`.

## Step 5: Decision and knowledge

Go through them in order; if you know the answer, propose it and get it approved.

- **Was a lasting decision made?** If the sentence "we did this that way because of this" can be formed, open `docs/decisions/NNNN-short-title.md` (next number: `ls docs/decisions | tail -1`). The format is the same as the existing decisions: `# NNNN · Title`, `- **Date:**` (date), `- **Status:** accepted`, `- **Related:** PREFIX-N` (related), followed by `## Context`, `## Decision` (decision), `## Consequences` (consequences). A rule that concerns only a single subfolder, where that folder has its own `CLAUDE.md`, is written there.
- **Has knowledge gone stale?** If the task touched a flow described by a page in `docs/knowledge/` or by `CLAUDE.md`, update that page. Don't rewrite it from scratch; change only the stale part. `bunx sutlac check` catches stale paths in the docs.

## Step 6: Commit and summary

The task file (and any opened task, decision or knowledge changes) goes into the same commit if the work hasn't been committed yet; if it has, it becomes a separate `docs:` commit. Show the message and get approval before committing.

The summary is three lines: whether the task closed (or what is waiting to be tried in `ready-for-test`), which checks ran, which doc was opened or updated. Don't ask what's next; `/task-start` is there for that.

## Rules

### Record rules (hold in every project)

- No close if the checks aren't green (except a notice task that doesn't concern the area).
- No close if there is an unmet criterion, a Acceptance item without evidence or an unanswered question. If the only thing left is an item waiting to be tried in the real environment, the task becomes `ready-for-test`, not `done`.
- No task is opened without a search (`/task-open`).
- The closing note is a comment; it is not written in the body.
- If decisions and knowledge aren't updated here, they are never updated; don't skip Step 5.

### Defaults (the root `CLAUDE.md` may say otherwise)

- A task that changed more than one area gets a sub-agent's read of the diff before it is closed (Step 2).
- An adaptation another area needs is done in the same task (Step 3).
- A task that falls out of this one is shown and approved before it is opened.
- The commit is shown and approved first (Step 6).
