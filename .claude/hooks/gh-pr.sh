#!/bin/sh
# Before an agent runs a Bash command: refuses `gh pr create`, and `gh pr edit` with --body, --body-file, -b or -F,
# since either writes a pull request's body without the provenance footer, and says the line to write instead
# (`bun run beep pr open …` or `bun run beep pr body <n> …`; CLAUDE.md, "Finished work becomes a pull request").
# Exit 2 hands the words back to the agent and the command does not run. A command that does not name `gh` and `pr`
# never starts Bun; a checkout without the program, or without Bun, says nothing. What it does not catch is written
# in packages/tooling/tool/cli/src/commands/Pr/PrHook.rules.ts.
payload=$(cat) || exit 0
case "$payload" in
  *gh*pr*) ;;
  *) exit 0 ;;
esac
root=$(cd "$(dirname "$0")/../.." && pwd) || exit 0
entry="$root/packages/tooling/tool/cli/src/commands/Pr/PrHook.main.ts"
[ -f "$entry" ] || exit 0
PATH="$HOME/.local/share/mise/shims:$PATH"
command -v bun >/dev/null 2>&1 || exit 0
said=$(printf '%s' "$payload" | (cd "$root" && bun "$entry") 2>/dev/null) || exit 0
[ -n "$said" ] || exit 0
printf '%s\n' "$said" >&2
exit 2
