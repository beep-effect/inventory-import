#!/bin/sh
# Before an agent runs a Bash command, through `bun run beep hook bash`: refuses `gh pr create`, and `gh pr edit` with --body, --body-file, -b or -F,
# since either writes a pull request's body without the provenance footer, and says the line to write instead
# (`bun run beep pr open …` or `bun run beep pr body <n> …`; CLAUDE.md, "Finished work becomes a pull request").
# It also refuses the pushes CLAUDE.md keeps for Benjamin: a force push, a push of every branch or tag, and a push to
# `main`, a `release/*` branch or a tag, including a bare `git push` from a checkout of `main`. Every other push runs
# without asking. Exit 2 hands the words back to the agent and the command does not run. A command that names neither
# `gh` and `pr` nor `git` and `push` never starts Bun; a checkout without the program, or without Bun, says nothing.
# What it does not catch is written in packages/tooling/tool/cli/src/commands/Pr/PrHook.rules.ts and PushHook.rules.ts.
payload=$(cat) || exit 0
case "$payload" in
  *gh*pr* | *git*push*) ;;
  *) exit 0 ;;
esac
root=$(cd "$(dirname "$0")/../.." && pwd) || exit 0
entry="$root/packages/tooling/tool/cli/src/bin.main.ts"
[ -f "$entry" ] || exit 0
PATH="$HOME/.local/share/mise/shims:$PATH"
command -v bun >/dev/null 2>&1 || exit 0
said=$(printf '%s' "$payload" | (cd "$root" && bun "$entry" hook bash) 2>/dev/null) || exit 0
[ -n "$said" ] || exit 0
printf '%s\n' "$said" >&2
exit 2
