#!/bin/sh
# After an agent edits a code file, the two idiom-rules laws read that one file (`bun run beep laws empty-checks
# <file>` and `laws module-headers <file>`, goals/idiom-rules I2 and I3), and so does `laws collections <file>` (no
# native Map or Set, 2026-11-29). If the edit added an emptiness test by
# `.length` or by `""`, or left a module without its JSDoc header, the agent is told the line and what to write instead
# while it still holds the change in mind, not at the next `bun run check`. Neither law has a ledger any more: every
# place is said but the named exceptions in the law's source. Exit 2 hands the words back to the agent; the edit
# stays. A file the laws do not read, or a checkout without them, says nothing. As defaults.sh, of which it is a copy
# for these two laws.
file=$(python3 -c 'import json, sys; print(json.load(sys.stdin).get("tool_input", {}).get("file_path", ""))' 2>/dev/null) || exit 0
case "$file" in
  *.ts | *.tsx | *.mts | *.cts | *.js | *.mjs | *.cjs | *.jsx) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] || exit 0
# The file's own checkout: an edit inside a worktree is read by that worktree's laws.
root=$(git -C "$(dirname "$file")" rev-parse --show-toplevel 2>/dev/null) || exit 0
[ -f "$root/packages/tooling/tool/cli/src/commands/Laws/IdiomRules.check.ts" ] || exit 0
PATH="$HOME/.local/share/mise/shims:$PATH"
command -v bun >/dev/null 2>&1 || exit 0
said=""
for law in empty-checks module-headers collections; do
  out=$(cd "$root" && bun packages/tooling/tool/cli/src/bin.main.ts laws "$law" "$file" 2>&1) || said="$said$out
"
done
[ -z "$said" ] && exit 0
printf '%s' "$said" >&2
exit 2
