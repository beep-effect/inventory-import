---
type: Decision
title: "The guard shape of test-asserts is fixed in this goal, with the None shapes"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Add it to step 11"
  - "Leave it out"
recommended: "Add it to step 11"
answer: "Add it to step 11"
decides: goals/safe-fixes#11
---

# The guard shape of test-asserts is fixed with the None shapes

## Question

The `None` shapes are 18 of the `test-asserts` ledger's 611 places. The design found a second safe shape the census
missed: `expect(S.is(X)(v)).toBe(true)` becomes `assertTrue(S.is(X)(v))`, about 209 places by a pattern search, with
the same passes and failures
([the fix designs](../../../goals/safe-fixes/history/2026-12-05-fix-designs.md#4-test-asserts-the-none-shapes)).
Is it added to this goal?

## Answer

Benjamin chose "Add it to step 11"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Add it to step 11.** The same kind of edit and import as the `None` fix; it clears about a third of the ledger.
  The lane first shows the two asserts fail on the same values.
- **Leave it out.** Step 11 clears 18; the 209 wait for the reviewed sweep.

## Reversing it

A new answered decision that supersedes this one, before the sweep runs.
