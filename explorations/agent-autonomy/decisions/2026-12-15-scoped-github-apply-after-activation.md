---
type: Decision
title: Apply only the reviewed GitHub settings after staging activation
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#3
options:
  - "Approve scoped apply after #1932 activation"
  - "Keep apply held"
recommended: "Approve scoped apply after #1932 activation"
answer: "Approve scoped apply after #1932 activation"
---

# Apply only the reviewed GitHub settings after staging activation

I approved the scoped apply after [PR 1932](https://github.com/beep-effect/inventory-import/pull/1932) activates
staging and the agent confirms the [reviewed plan](../../../goals/consoles-as-code/history/2026-12-15-github.md)
is unchanged. The agent recommended the same.

The scope is Repository, Main, MergeQueueBranches, ReferencePoint, ReleaseBranches, ReleaseTags, TurboCache*,
Preview* and Staging*. The plan has 10 creates, 8 updates and 5 ruleset adoptions, including adding the
Not held check on main. It has zero production rows, deletions or replacements. Leave activation to the cutover
operator. A different plan needs review before applying it.
