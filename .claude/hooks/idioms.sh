#!/bin/sh
# After an agent edits a code file, the three idiom-rules laws read that one file (`bun run beep laws empty-checks
# <file>`, `laws module-headers <file>` and `laws native-arrays <file>`; goals/idiom-rules I2 and I3, and ID-3 of
# docs/standards/idioms.md). If the edit added an emptiness test by `.length` or by `""`, left a module without its
# JSDoc header or called a list method the type-check misses, the agent is told the line and what to write instead
# while it still holds the change in mind, not at the next `bun run check`. A file its ledger names is held at its
# number: only a place it gains is said. Exit 2 hands the words back to the agent; the edit stays. A file the laws do
# not read, or a checkout without them, says nothing. As defaults.sh, of which it is a copy for these three laws.
file=$(python3 -c 'import json, sys; print(json.load(sys.stdin).get("tool_input", {}).get("file_path", ""))' 2>/dev/null) || exit 0
case "$file" in
  *.ts | *.tsx | *.mts | *.cts | *.js | *.mjs | *.cjs | *.jsx) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] || exit 0
# The file's own checkout: an edit inside a worktree is read by that worktree's laws against its ledgers.
root=$(git -C "$(dirname "$file")" rev-parse --show-toplevel 2>/dev/null) || exit 0
[ -f "$root/packages/tooling/tool/cli/src/commands/Laws/IdiomRules.check.ts" ] || exit 0
PATH="$HOME/.local/share/mise/shims:$PATH"
command -v bun >/dev/null 2>&1 || exit 0
said=""
for law in empty-checks module-headers native-arrays; do
  # A checkout cut before a law came in does not have it: skip it there, as a checkout without the laws says nothing.
  grep -q "Command.make(\"$law\"" "$root/packages/tooling/tool/cli/src/commands/Laws/Laws.command.ts" 2>/dev/null || continue
  out=$(cd "$root" && bun packages/tooling/tool/cli/src/bin.main.ts laws "$law" "$file" 2>&1) || said="$said$out
"
done
[ -z "$said" ] && exit 0
printf '%s' "$said" >&2
exit 2
