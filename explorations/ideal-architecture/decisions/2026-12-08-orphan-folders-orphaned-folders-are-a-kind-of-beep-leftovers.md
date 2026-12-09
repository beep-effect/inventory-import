---
type: Decision
title: "Orphaned package folders are a kind of beep leftovers"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "New kind in beep leftovers"
  - "Extend beep purge"
  - "A new beep command"
recommended: "New kind in beep leftovers"
answer: "New kind in beep leftovers"
decides: goals/check-footprint#16
---

I chose where the command for
[orphaned package folders](2026-12-08-orphan-folders-a-stale-folder-is-an-orphaned-package-folder.md) lives:
`bun run beep leftovers folders`, with a fourth `LeftoverKind` beside `DevStack`, `Worktree` and `RunRecords`. It
reuses the `Removable` and `Kept` verdicts and the table of `leftovers list`, and the git hooks call it with
`--remove`. The agent recommended the same.

One command then lists everything the repository left on the host.

Turned down: an orphans pass in `bun run beep purge`, which also deletes the `node_modules` of live packages and has
no keep-and-say-why output, and a new command with a schema and report of its own.

To reverse: move the kind to a command of its own; the hook's jobs name the new one.
