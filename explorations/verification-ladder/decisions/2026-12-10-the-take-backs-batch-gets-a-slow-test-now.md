---
type: Decision
title: "The take-back's D1 batch gets a slow test now"
date: 2026-12-10
state: superseded
chose: benjamin
asked: dialog
options:
  - "Yes, a slow test now in a small PR"
  - "When a goal next changes importTakeBack.ts"
  - "No test"
recommended: "Yes, a slow test now in a small PR"
answer: "Yes, a slow test now in a small PR"
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-26-confirm-and-take-back-are-answered-by-the-model-alone"
---

# The take-back's D1 batch gets a slow test now

I chose; the agent recommended the same.

## Question

Trial 4 ([report 05](../research/05-trial-4-a-take-back-stopped-midway.md)) showed that D1's one batch in
`importTakeBack.ts` is what keeps a take-back all-or-nothing in the stored records, and that a split of that batch
passes no test known to it; the trial caught the planted split with a database trigger that refuses the delete.
Is that stop made a permanent slow test now?

## Answer

Yes, in a small pull request of its own: a slow test beside `TakeBack.slow.test.ts` plants the refusing trigger on
its workerd D1, presses Take back, and reads what is stored (items, item rows, the batch's taken-back mark, the
Activity line, the outcomes). It is seen to fail with the batch split before it is called done.

## Rationale

The batch is the only guard of a rule the person relies on, and nothing in CI holds it today. A slow test keeps it
held by every later change, at the cost of one more test of a kind the package already runs.

## How to reverse

A new decision that removes the test, or moves the guard into the goal that next changes the take-back's write.
