---
type: Decision
title: "A red night stops merges at the gate alone, not the groups already queued"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection#1
options:
  - "The gate alone"
  - "Fail queued groups too"
recommended: "The gate alone"
answer: "The gate alone"
---

# A red night stops merges at the gate alone

## Question

A red night is `main` red, and `bun run beep pr merge` refuses to add a pull request to the merge queue until it is
mended. Does a red night also fail the merge groups already in the queue?

## Answer

Benjamin chose "The gate alone"; the agent recommended the same (dialog, 2026-12-09).

The merge gate refuses new entries while the night is red. A group already in the queue runs and lands as before.

## Rationale

A group already queued is proved by its own forced run of everything on the tree that lands. Failing it would need a
second mechanism beside the gate, which the red-night decision asked not to build: a red night sets the state the
gate already refuses on.

## Options

- **The gate alone.** The groups queued before the night turned red still land on their own proof.
- **Fail queued groups too.** Nothing lands while the night is red; a second mechanism in the merge group's run.

## How to reverse it

A new answered decision that supersedes this one, and a step in `ci.yml` that reads the night on a merge group.
