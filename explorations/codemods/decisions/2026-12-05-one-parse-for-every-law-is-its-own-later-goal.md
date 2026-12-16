---
type: Decision
title: "Moving every law to one parse a file is its own goal, after the first"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "After the first goal"
  - "In the first goal"
  - "Never"
recommended: "After the first goal"
answer: "After the first goal"
---

# One parse for every law is its own later goal

## Question

The 46 ledger laws run in one process and still parse every file once a law: 418 s in one CI run, and the root laws'
job has a median of 7 min 42 s. The records say a few heavy laws, not parsing, make it long
([research 02](../research/02-engines-and-costs.md#3-what-the-checks-cost-today)). When do the existing laws move to
one parse a file?

## Answer

Benjamin chose "After the first goal"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **After the first goal.** Its own goal, measured against the 418 s record. The first goal builds the one-parse
  runner only for the laws that have a fix, which the hook needs.
- **In the first goal.** One design and no rework; the first goal grows and the repairs wait.
- **Never.** The 46 stay one parse a law, and speed work goes to the few heavy laws.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one.
