---
name: task-open
description: Use when opening a new task - when the user describes a bug or request, when a finding outside the current scope comes up during work, or when another area needs a notice. Searches existing tasks first and opens no new task if one matches; otherwise writes the task file under docs/tasks/ with durable text and observable acceptance criteria. On request, adds the design as a dated comment.
argument-hint: "[short description, in your own words]"
---

# Open a task

> **Prefix and project info.** Below, `PREFIX-N` is a task number; the prefix is in `docs/config.json` > `prefix` (e.g. `KES` → `KES-12`, file docs/tasks/KES-12.md). In commands, write the real prefix in place of `PREFIX`. Everything project-specific (the check command, areas/apps, test accounts, the pitfalls of parallel work) is in the root `CLAUDE.md` and in `docs/knowledge/`; this skill reads it from there and does not assume it from memory.
>
> Follow the configured statuses in `docs/config.json`. For legacy projects with only `review` as the test stage, keep that status for pending verification and coordinate testing manually.

> **Record rules and defaults.** This skill holds two kinds of rules. *Record rules* keep the task record trustworthy and hold in every project: no task is opened without a search; no Acceptance item is marked without evidence, and an item that could not be tried leaves the task in `ready-for-test`; the file format is kept (the body is the definition, a comment is the record of what happened, the comments section is last); a sub-session does not write to `docs/` or the root `CLAUDE.md`. Everything about *how the work is developed* is a default: how a branch reaches the main branch, when commits and pushes happen and who approves them, whether a sub-agent critiques a big task, which model a sub-session runs on, where an adaptation for another area is done, the shape of a design comment. Where the root `CLAUDE.md` says otherwise about one of these, follow `CLAUDE.md` and say in one line that you did. Where it says nothing, the default applies as written; a default is not optional. The Rules section at the end says which is which.

A task is read months after it was found, by someone who wasn't there, after the code around it has changed. Write for that reader.

Format, template and queries: `docs/tasks/README.md`. Valid values are in `docs/config.json`; read them from there, don't write them from memory.

## Step 1: Don't open without searching

**No task is opened without a search.** Not for an obvious bug, not for something you just found yourself, not for a piece that falls out while splitting a task. The search gets skipped most where "this is definitely new" is said; when it is skipped, the same topic splits into two separate records.

At least two searches, with two different vocabularies; closed tasks included:

```bash
grep -li '<symptom, in product language: "order cancellation", "invoice attachment">' docs/tasks/PREFIX-*.md
grep -li '<mechanism: endpoint fragment, error code, field name>' docs/tasks/PREFIX-*.md
```

Show the title and status of the hits in one go: `grep -H -e '^title:' -e '^status:' <files>`.

- **Open match** → don't open a new task. Add the evidence to that task: if it is a notice for another area, a dated line in `## Notes`; otherwise a comment (`bunx sutlac comment PREFIX-N "..."`, or the text on stdin; by hand: `docs/tasks/README.md` > Comments). If it changes the scope, say so in that comment.
- **Partial match** → write there first, make only the uncovered remainder a new task, and state in the first line of its `## Context` which task it was split from.
- **Closed match** → this is a regression, not the same task. Open a new task and write `Regression: PREFIX-N` in the first line.

Tell the user in one sentence which searches you ran and what came up. A search that isn't reported counts as not done.

## Step 2: One task or several

Problems that can be fixed separately and verified independently of each other are separate tasks. Symptoms that come from a single root behaviour are one task. If undecided, pick the thin task: a thick task with two of its three criteria passing neither closes nor goes back.

- If more than one area (app, package) carries the same change, it is one task with all the tags: `tags: [api, web]`. A separate task per area only if the work will really be done at separate times.
- When splitting, open the blocker first and record the order on the one that follows, in its `after` field: `bunx sutlac set PREFIX-M after PREFIX-N` (by hand: `after: [PREFIX-N]` in the frontmatter). Use it only for real ordering (B can't be tried before A is finished): a task whose `after` lists an open task is left out of `bunx sutlac list --ready` and is not handed out in parallel with it. To say "related", write `Related: PREFIX-N` in the Context instead.
- Each piece is a separate task and needs the Step 1 search separately.

**A second pair of eyes first on a big task** (a default). If the task brings a new screen, table, app or sync, changes more than one area, or will take longer than a few days, have a sub-agent critique the proposal and what Step 1 found before you write it (if the project has an agent for critique or architecture under .claude/agents/, that one; otherwise a general sub-agent: "is this task needed, can it be made smaller, who will use it?"). Show its verdict (including "Shrink it" and "Drop it") to the user; the user decides. It is not called for a bug fix or a small task. If the solution has more than one serious option, the comparison goes into the design comment in Step 5.

## Step 3: Write

The test: after a refactor renames every file the task touches, does the task still say something true?

- **Write the behaviour, not the code.** "A branch user sees another branch's order in the order list", not "`buildOrderFilter` skips the scope". The second becomes wrong the moment the function is split, and ties the solution to one place.
- **No file path, line number or symbol name in Context and Acceptance.** They are what goes stale fastest. An endpoint path (`GET /api/v1/orders`) and a field name are a contract and may be written.
- **The product's own words:** the name the user and the team give that thing (order, branch, invoice...). Don't invent module names.
- **For a bug, reproduction steps are mandatory:** numbered, concrete; which role, which account, which data. If you can't reproduce it, what you have is a suspicion, not a task; write it as a comment on a related task.
- **Raw evidence** (stack trace, query output, failing test) sits in Context inside a code block, with what produced it and at which commit written down. The text around it must make sense on its own even after the block goes stale.
- **Readable in thirty seconds.** Something that needs a long explanation is usually something that needs splitting.

### Acceptance

`## Acceptance` is the list of what will be proven when the task is closed. Each item is a claim that can be called true or false without reading the code; numbered, one per line:

```md
## Acceptance
1. A branch user sees only their own branch's orders in the order list.
2. The detail of an out-of-scope order returns 403.
```

A criterion that can't be observed ("the code will be cleaner") can't be proven at closing; either make it observable or remove it. `## To-do` (to-dos, `- [ ] api: ...`) is how the work is split up, Acceptance is what will be true.

### Fields

- `status: todo`. Don't start a task opened for someone else and don't put it in a sprint: `sprint` stays empty unless the user says otherwise. If the user names a sprint, it can be the active one or a planned one (`bunx sutlac sprint` lists them); write its number.
- `priority`: `normal` unless the user said otherwise. A data leak in production, an authorization hole or a bug that stops the customer is `high`; if so, propose it.
- `title` is a sentence, not a label: "Order list doesn't apply branch scope", not "Order bug".
- `created`: `date +%F`.

Number: `bunx sutlac next` (if the command is missing, `docs/tasks/README.md` > New task). Right before writing the file, check that the number is free (`ls docs/tasks/PREFIX-<N>.md`).

## Step 4: Approval and commit

If the user didn't ask for the task themselves (a finding from ongoing work, a notice task), show the title, tags and Acceptance before writing the file and get approval. Don't open a task without approval.

After opening, state the number and the file path. Opening a task doesn't require a commit; if it is part of ongoing work it goes into the same commit as that work, otherwise into a `docs: open PREFIX-N` commit (show the message, get approval).

## Step 5: Design (on request)

If the user wants to open the task by talking through the "how", the design is written **as a comment**, not in the body: the body is the durable problem definition, the design is a snapshot of one particular day and may contain file paths and symbol names. Don't write a plan, don't break it down file by file: the code changes before the task starts, and an old plan sends its reader to the wrong place.

Pipe it to `bunx sutlac comment PREFIX-N` (the command writes the `### <date time>` heading; by hand, write that heading yourself):

```md
**Design — 2026-10-25**

Behaviour and scope: ...
Decisions: ... (what each rests on)
Questions asked:
- Question: ... · Choice: ... · If not asked: ...
Rejected options: ... (why)
Criteria tests can't prove: ... (why)
```

`/task-start` reads this comment and checks whether it still holds against the code.

## Asking questions

The same rule in this skill and in `/task-start`:

- **Describe the situation before asking:** what is happening and for whom, where you found it (the result, not a search dump), what you plan to do, which questions remain open. A few sentences; a summary longer than one screen isn't doing its job.
- **Ask only if these three are true together:** two readings lead to clearly different work, the repo (rule, convention, existing code) doesn't settle it, the wrong choice is expensive. Otherwise decide and record it.
- **One question, recommended option first** (`(Recommended)`); the option description states the outcome for the product, not the mechanism.
- **The answer goes on record:** what was asked, what was chosen, what would have been done had it not been asked. Without the third, nobody can tell later whether the user changed the outcome or confirmed it.

## Rules

### Record rules (hold in every project)

- No task without a search; no new task if there is a match. The search is reported.
- Context and Acceptance describe behaviour; file paths stay in Notes and in the design comment.
- Acceptance items are observable claims.
- A design is a comment, not part of the body.

### Defaults (the root `CLAUDE.md` may say otherwise)

- A task the user did not ask for is shown and approved before the file is written (Step 4).
- A task opened for someone else is `todo` and has no sprint.
- A big task gets a sub-agent's critique before it is written (Step 2).
- The commit that carries the task file is shown and approved first (Step 4).
- The design comment follows the template in Step 5.
