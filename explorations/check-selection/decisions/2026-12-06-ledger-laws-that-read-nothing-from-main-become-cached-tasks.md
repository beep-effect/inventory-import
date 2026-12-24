---
type: Decision
title: "The ledger laws that read nothing from main become cached tasks with inputs"
date: 2026-12-06
state: superseded
chose: benjamin
asked: dialog
decides: goals/check-selection#3
options:
  - "Cached tasks with inputs"
  - "One process, selected by inputs"
  - "Leave as they are"
recommended: "Cached tasks with inputs"
answer: "Cached tasks with inputs"
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-24-shared-law-parse"
---

# The ledger laws that read nothing from main become cached tasks with inputs

## Question

Twenty-one of the 46 ledger laws no longer compare anything with `main`: their ledgers were emptied and deleted
([research 03](../research/03-what-each-law-reads.md), "Twenty-one ledger laws compare nothing with main"). They run
uncached inside `ledger-laws:check`. What do they become?

## Answer

Benjamin chose "Cached tasks with inputs"; the agent recommended the same (dialog, 2026-12-06).

Each of the 21 gets its own task with `inputs` and turbo's cache, as `collections:check` has, and leaves
`ledger-laws:check`. Turbo replays one when nothing it reads changed. Each then starts its own CLI when it does run.

## Options

- **Cached tasks with inputs.** Replayed when nothing they read changed; `ledger-laws:check` loses about 222 s of its 418 s.
- **One process, selected by inputs.** Keeps the one reading of the tree; never replayed.
- **Leave as they are.** They run on every code change.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one.
