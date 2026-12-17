#!/usr/bin/env bash
# SessionStart. In the main checkout of a repo that uses sutlac: prints a short brief (active and planned sprints,
# started tasks, counts) and which skill to use when, so the session knows the tracker is there
# without being told. In a git worktree (sub-session): reminds the session of its rules and runs the
# project's own worktree setup if there is one (scripts/worktree-setup.sh).
# Prints nothing in a repo that does not use sutlac.
r="${CLAUDE_PROJECT_DIR:-$(pwd)}"
here=$(cd "$(dirname "$0")" && pwd)

if [ "${1:-}" = codex ]; then
  r=$(git rev-parse --show-toplevel) || exit 0
  if [ -f "$r/.git" ]; then
    main=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
    [ -f "$main/docs/config.json" ] || exit 0
    echo "Sütlaç worker: read tasks from $main/docs/tasks/. Leave docs/ and root instruction files unchanged. Use \$task-work and report in .worktree/report.md."
    exit 0
  fi
fi

if [ ! -f "$r/.git" ]; then # in a worktree .git is a file; in the main checkout a directory
  top=$(git -C "$r" rev-parse --show-toplevel 2>/dev/null) || top="$r"
  [ -f "$top/docs/config.json" ] || exit 0 # a repo that does not use sutlac
  # The CLI: next to this hook (plugin), or installed in the project (hooks copied by `sutlac skills`).
  cli=""
  for c in "$here/../src/cli.ts" "$top/node_modules/sutlac/src/cli.ts" "$top/packages/sutlac/src/cli.ts" "$r/node_modules/sutlac/src/cli.ts"; do
    [ -f "$c" ] && cli="$c" && break
  done
  out=""
  if [ -n "$cli" ] && command -v bun >/dev/null 2>&1; then
    out=$(bun "$cli" brief --dir "$top/docs" 2>/dev/null) || out=""
  fi
  [ -n "$out" ] || out="Work in this repo is tracked as task files in docs/tasks/ with sutlac (format: docs/tasks/README.md)."
  p="/"
  [ -n "${CLAUDE_PLUGIN_ROOT:-}" ] && p="/sutlac:" # plugin skills are namespaced; copied ones are not
  [ "${1:-}" = codex ] && p='$'
  cat <<EOT
$out
- Work that has no task yet: ${p}task-open (searches the existing tasks first).
- Starting or resuming a task, or "where were we": ${p}task-start.
- A task is finished: ${p}task-close (closes with evidence; runs the checks).
EOT
  exit 0
fi

cd "$r" || exit 0

main=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)")
[ -d "$main/docs" ] || exit 0 # a repo that does not use sutlac

mkdir -p .worktree
setup_out=""
if [ -f scripts/worktree-setup.sh ]; then
  if ! setup_out=$(bash scripts/worktree-setup.sh 2>&1); then
    echo "Worktree setup failed (bash scripts/worktree-setup.sh):"
    echo "$setup_out"
  fi
fi

# Without Bun the docs guard (guard-docs.sh) cannot run; say so where the session will read it.
command -v bun >/dev/null 2>&1 || setup_out="- WARNING: bun was not found on PATH, so the hook that blocks writes to docs/ is OFF. Follow the rule above yourself, and tell the user that the docs guard is not running.
$setup_out"

cat <<EOT
This session runs in a worktree: it is a sub-session.
- Main checkout: $main. Read task files from there: $main/docs/tasks/ (the copy in the worktree may be stale).
- Do not write to docs/ or the root CLAUDE.md (the hook blocks it); task status, comments, new tasks, knowledge and decisions belong to the main session. Put findings and doc suggestions in .worktree/report.md (Findings / Doc suggestions).
- Workflow: /task-work <task number>.
$setup_out
EOT
exit 0
