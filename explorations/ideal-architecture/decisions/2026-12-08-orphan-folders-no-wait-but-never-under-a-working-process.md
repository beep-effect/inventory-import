---
type: Decision
title: "An orphaned package folder is removed at once, unless a process works in it"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "No wait, skip if a process is in it"
  - "No wait, no process check"
  - "Two quiet hours, as the others"
recommended: "No wait, skip if a process is in it"
answer: "No wait, skip if a process is in it"
decides: goals/check-footprint#16
---

I chose how long an
[orphaned package folder of build outputs](2026-12-08-orphan-folders-an-orphan-of-build-outputs-only-is-removed-unasked.md)
waits before it is removed: not at all. It goes on the checkout or merge that orphans it, unless a process has a file
open in it or works in it; that one is passed over and goes on the next checkout. The agent recommended the same.

The [two quiet hours](2026-12-05-check-footprint-merged-worktrees-quiet-for-two-hours.md) of the other leftovers guard
a folder another session may be about to use again. An orphan in the checkout just switched is nobody's, and a wait
would keep it in front of agents for hours.

Turned down: no process check, which lets a turbo task still writing there fail or make part of the folder again, and
two quiet hours.

To reverse: give the kind the `quietWorktreeAge` window in the leftovers rules.
