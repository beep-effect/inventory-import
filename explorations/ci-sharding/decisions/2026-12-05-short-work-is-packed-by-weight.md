---
type: Decision
title: "Short work is packed onto shared runners by weight, except where a recorded reason keeps a task alone"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Pack by weight, isolation kept"
  - "One job per concern, as today"
recommended: "Pack by weight, isolation kept"
answer: "Pack by weight, isolation kept"
---

# Short work is packed by weight

## Question

Four jobs take a runner and its 25 s of setup for under two and a half minutes of work: the model's proofs (30 s),
the reasoner (65 to 78 s), two reviewers (101 to 129 s) and the catalog's screens (107 to 140 s). Should the plan
pack short work onto shared runners?

## Answer

Benjamin chose "Pack by weight, isolation kept"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Pack by weight, isolation kept.** The partition table bins short tasks together up to the ceiling, except where a
  recorded reason keeps a task alone: the fold and the sample of mutants were separated for load, and the reasoner
  needs Java. Likely two or three fewer jobs a run, and a red run still names the task that failed.
- **One job per concern, as today.** Each keeps its runner and its name in the list of checks: about four runners a
  run for work that fits on one or two.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one; a task is given a partition of its own in the table.
