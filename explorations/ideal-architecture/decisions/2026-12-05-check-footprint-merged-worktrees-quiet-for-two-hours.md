---
type: Decision
title: "A merged, clean worktree is removed on request only after two quiet hours"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "2 hours"
  - "24 hours"
  - "No wait"
recommended: "2 hours"
answer: "2 hours"
decides: goals/check-footprint#12
---

I chose how long git must have written nothing to a worktree before `bun run beep leftovers worktrees --remove
<path>` may take it: two hours. The worktree must also be merged into origin/main, unlocked, free of changes and free
of any process working in it, and it is named one by one. On the day of the choice the machine had 54 merged
worktrees, 5 of them removable under this rule. The agent recommended the same.

It is my rule for the pre-push hook's old leftovers,
[unused for two hours](2026-12-04-check-footprint-the-hooks-old-unmarked-leftovers.md), applied to the same kind of
thing: a folder another session may be about to use again. The window is the one named value `quietWorktreeAge` in
the leftovers rules.

Turned down: 24 hours, which keeps finished worktrees listed a day longer, and no wait, which could remove a worktree
seconds after its merge.
