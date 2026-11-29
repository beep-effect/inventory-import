#!/usr/bin/env bash
# After an agent writes a .ts file, hints a just-written effect/Schema field whose name reads as a duration, an
# instant, a byte size, a URL, a host, a port or a version while its schema decodes to a primitive
# (`bun run beep schema-idioms hint <file>` says the same for a whole file). Advisory: it always exits 0, says each
# hint once per field per session, and says nothing without one. From beep-effect's hook of the same name; the
# program and the paths it skips are packages/tooling/tool/cli/src/commands/SchemaIdioms.
set -u

payload="$(cat 2>/dev/null || true)"

if command -v jq >/dev/null 2>&1; then
  file="$(printf '%s' "$payload" | jq -r '.tool_input.file_path // empty' 2>/dev/null || true)"
else
  file="$(printf '%s' "$payload" | grep -o '"file_path"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n 1 | sed 's/.*"\([^"]*\)"$/\1/')"
fi

# Extension gate only, so Bun never starts for other files; the program applies the declaration, generated and test
# exclusions itself.
case "$file" in
  *.ts | *.tsx | *.mts | *.cts) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] || exit 0

# The file's own checkout: an edit inside a worktree is read by that worktree's program.
root="$(git -C "$(dirname "$file")" rev-parse --show-toplevel 2>/dev/null)" || exit 0
entry="$root/packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIdiomsHook.main.ts"
[ -f "$entry" ] || exit 0
PATH="$HOME/.local/share/mise/shims:$PATH"
command -v bun >/dev/null 2>&1 || exit 0

# State lives in an owner-only directory, one file per checkout; it holds only digests of the remembered
# (session, file, field, kind) hints.
state_dir="${XDG_RUNTIME_DIR:-${TMPDIR:-/tmp}}/beep-schema-idiom-$(id -u)"
(umask 077 && mkdir -p "$state_dir") 2>/dev/null || exit 0
{ [ -d "$state_dir" ] && [ ! -L "$state_dir" ] && [ -O "$state_dir" ]; } || exit 0
chmod 700 "$state_dir" 2>/dev/null || exit 0
export BEEP_SCHEMA_IDIOM_STATE="${BEEP_SCHEMA_IDIOM_STATE:-$state_dir/$(printf '%s' "$root" | cksum | cut -d' ' -f1).json}"
# A symlinked state file is refused so its target is never overwritten.
[ -L "$BEEP_SCHEMA_IDIOM_STATE" ] && exit 0

printf '%s' "$payload" | (cd "$root" && bun "$entry") 2>/dev/null || true
exit 0
