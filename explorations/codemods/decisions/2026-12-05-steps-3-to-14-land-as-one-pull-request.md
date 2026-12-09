---
type: Decision
title: "Steps 3 to 14 of safe-fixes land as one pull request"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "One PR, #1387"
  - "Three PRs, one at a time"
recommended: "One PR, #1387"
answer: "One PR, #1387"
decides: goals/safe-fixes
---

# Steps 3 to 14 land as one pull request

## Question

Steps 3 to 14 of `goals/safe-fixes` (the one edit hook, the seven safe fixes with `lint:fix`, and the hook applying
fixes) stood together on one draft pull request opened only to read hosted CI. Does that pull request become the real
one for all of them, after the applier's own merges, or are they published as three?

## Answer

Benjamin chose "One PR, #1387"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **One PR, #1387.** The draft goes ready and through the gate once green, after the applier's pull request. One set
  of CI rounds and one place in the merge queue; the review is larger, steps 3 to 14 in one diff.
- **Three PRs, one at a time.** The draft is closed and the one edit hook, then the fixes with `lint:fix`, then the
  hook applying fixes are published, each merged before the next opens. Smaller reviews, three full CI rounds and
  three passes through the queue.

Recommended: the first. The three cannot be stacked, the merge queue was slow that day, and the fixes hosted CI asks
for are made once on the tip that holds all three.

## Reversing it

Before the pull request merges, a new answered decision that supersedes this one and splits it. After, nothing to
reverse: the code is in `main` either way.
