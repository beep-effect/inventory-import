---
type: Decision
title: "A fourth trial stops a take-back midway"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "A fourth trial: a take-back stopped midway"
  - "Park the packet, gaps listed"
  - "Seed a goal for gap #4 now"
  - "A fourth trial on gap #6: the HTTP API"
recommended: "A fourth trial: a take-back stopped midway"
answer: "A fourth trial: a take-back stopped midway"
---

# A fourth trial stops a take-back midway

I chose; the agent recommended the same.

## Question

The three trials are run. Trial 1 ([report 02](../research/02-trial-1-a-quint-model-replayed-on-the-writer.md))
ended in two plain tests, trial 2 (Bombadil on the import's screens) found no defect and its report names no goal,
and trial 3 (the verify-import skill) is kept as built. The packet asks which gap is worth a goal. The highest of
the [ranked gaps](../research/01-the-ladder-rung-by-rung-and-checked.md#ranked-gaps) that no trial touched is the
fourth: a take-back stopped partway in the Workers runtime. The import rules promise a take-back is one atomic
write, and nothing checks it. What happens to the packet now?

## Answer

The packet stays active and runs a fourth scratch trial. It starts a take-back on a stack holding a confirmed
import, stops it partway through its walk in the Workers runtime (`abortAllDurableObjects` mid-walk, as the census
names it), and reads what is stored: every record either still there or gone, and the take-back recorded only when
the walk finished. As with the other trials, it is done only when it has been seen to fail on a planted break that
makes the walk non-atomic, and to pass on the code as it is. No goal is seeded until it reports.

## Rationale

The fourth gap rests on a rule the person relies on, a take-back that cannot leave half an import behind, and on
nothing else this repository checks: Verify leaves the sagas out, and trial 1 modelled orderings, not a stop. A
trial costs no goal slot, while new goals enter one in, one out and `goals/workflow-table` is already waiting.
Parking the packet would leave that rule unchecked. Seeding the goal now would spend the slot before knowing whether
the walk breaks. The HTTP API trial (gap 6) reaches wider but guards no promise of the import's rules.

## How to reverse

A new decision that parks the packet with the gaps listed, or that seeds a goal for gap 4 or gap 6 without a trial.
