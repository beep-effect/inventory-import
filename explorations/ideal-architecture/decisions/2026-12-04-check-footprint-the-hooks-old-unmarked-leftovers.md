---
type: Decision
title: "The hook's old unmarked leftovers are removed on request, when unused for two hours"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Remove on request, unused 2 h"
  - "List only, I delete"
  - "Remove them once, now"
recommended: "Remove on request, unused 2 h"
answer: "Remove on request, unused 2 h"
decides: goals/check-footprint#2
---

I chose what happens to what the pre-push hook left before step 2 of
[check-footprint](../../../goals/check-footprint/PLAN.md): 9 clones (about 3.2 GiB), 9 empty folders and 10 refs
under `~/.cache/claude-tmp`, none carrying an owner's mark. `bun run beep ci leftovers` lists them with size and
age. With `--remove` it deletes only those of this repository's hook that no process has open and that were not
touched for two hours. Nothing is deleted without the flag. The agent recommended the same.

The new clean-up removes only what carries the mark of a run whose process is gone, so it never touches these by
itself, and [the goal's constraint](../../../goals/check-footprint/SPEC.md) forbids removing what may be another
session's work.

Turned down: listing only, and deleting the nine once by hand.
