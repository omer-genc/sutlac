#!/usr/bin/env bash
# PreToolUse: a session in a worktree (sub-session) cannot write to docs/ or the root CLAUDE.md.
# Task status, comments, new tasks, knowledge and decisions are updated in the main session; the
# sub-session writes them to .worktree/report.md. Blocks nothing in the main checkout.
# The decision is in guard-docs.ts and runs on Bun, which the package already requires.
r="${CLAUDE_PROJECT_DIR:-}"
if [ "${1:-}" = codex ]; then
  r=$(git rev-parse --show-toplevel) || exit 0
  export CLAUDE_PROJECT_DIR="$r"
fi
[ -n "$r" ] && [ -f "$r/.git" ] || exit 0 # in a worktree .git is a file; in the main checkout a directory

if ! command -v bun >/dev/null 2>&1; then
  echo "sutlac: the docs guard is OFF in this worktree session because bun was not found on PATH; writes to docs/ and the root CLAUDE.md are not blocked. Install Bun (https://bun.sh) to turn it back on." >&2
  exit 0
fi
exec bun "$(cd "$(dirname "$0")" && pwd)/guard-docs.ts"
