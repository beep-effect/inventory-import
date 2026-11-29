#!/bin/sh
# After an agent edits a .ts or .tsx file, the dual and shape-rules laws read that one file
# (`bun run beep laws shapes <file>`). If it now holds more places than its exceptions allow (a service
# with no named shape, a generator with no `Effect.fn.Return`, a named generator or module-scope function of two values that is not dual, a
# schema without its types, a named struct), the agent is told the law, the lines and what to write instead while it
# still holds the change in mind. Exit 2 hands the words back to the agent; the edit stays. A file the laws do not
# read, or a checkout without them, says nothing.
file=$(python3 -c 'import json, sys; print(json.load(sys.stdin).get("tool_input", {}).get("file_path", ""))' 2>/dev/null) || exit 0
case "$file" in
  *.ts | *.tsx) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] || exit 0
# The file's own checkout: an edit inside a worktree is read by that worktree's laws against its own ledgers.
root=$(git -C "$(dirname "$file")" rev-parse --show-toplevel 2>/dev/null) || exit 0
[ -f "$root/packages/tooling/tool/cli/src/commands/Laws/Sweep.check.ts" ] || exit 0
PATH="$HOME/.local/share/mise/shims:$PATH"
command -v bun >/dev/null 2>&1 || exit 0
said=$(cd "$root" && bun packages/tooling/tool/cli/src/bin.main.ts laws shapes "$file" 2>&1) && exit 0
printf '%s\n' "$said" >&2
exit 2
