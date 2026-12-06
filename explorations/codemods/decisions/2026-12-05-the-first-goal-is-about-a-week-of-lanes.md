---
type: Decision
title: "The first goal's appetite is small: about a week of lanes"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Small: about a week of lanes"
  - "Two or three days, hook only"
  - "No box"
recommended: "Small: about a week of lanes"
answer: "Small: about a week of lanes"
decides: goals/safe-fixes
---

# The first goal is about a week of lanes

## Question

What is the appetite for the first goal, `safe-fixes`: the applier, one edit hook in place of four, seven syntax
fixes and their sweeps?

## Answer

Benjamin chose "Small: about a week of lanes"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Small: about a week of lanes.** The applier, the hook and the seven fixes land as separate small pull requests,
  one sweep at a time. If folding the hooks proves harder than a week, the fixes ship in `lint:fix` first and the
  fold is cut to its own goal.
- **Two or three days, hook only.** The applier and the one hook with the three import repairs; the seven fixes
  become a second goal.
- **No box.** It runs until every item is done.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one.
