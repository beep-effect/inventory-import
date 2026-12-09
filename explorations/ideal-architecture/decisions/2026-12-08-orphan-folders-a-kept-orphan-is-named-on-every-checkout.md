---
type: Decision
title: "A kept orphaned folder is named on every checkout"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "One line each, every checkout"
  - "Only in the command's list"
  - "Fail `bun run check` on them"
recommended: "One line each, every checkout"
answer: "One line each, every checkout"
decides: goals/check-footprint#16
---

I chose how the hook speaks of an
[orphaned package folder it keeps](2026-12-08-orphan-folders-an-orphan-of-build-outputs-only-is-removed-unasked.md)
because it holds more than build outputs: one line on standard error, `KEPT <folder>: holds <what>`, after each
checkout and merge until the folder is dealt with. The agent recommended the same.

None of the three orphans found that day would be kept, so the line is rare, and it stops when the folder is gone.

Turned down: saying it only in the command's list, where nobody is told, and a law that fails `bun run check`, which
would fail a local check on what hosted CI cannot see and invite an agent to delete local data to pass.

To reverse: the hook's jobs run the command with its kept rows silenced.
