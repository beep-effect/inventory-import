---
type: Decision
title: "A guard given to toBe(false) becomes assertFalse, in the same fix"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep assertFalse"
  - "Take it out"
recommended: "Keep assertFalse"
answer: "Keep assertFalse"
decides: goals/safe-fixes#11
---

# A guard given to toBe(false) becomes assertFalse

## Question

[The guard shape](2026-12-05-the-guard-shape-of-test-asserts-is-fixed-with-the-none-shapes.md) covers
`expect(S.is(Row)(row)).toBe(true)`, written as `assertTrue(…)`. The ledger also holds 49 places of the same guard
given to `.toBe(false)`. `assertFalse(self: boolean)` is `strictEqual(self, false)`, so a test fails exactly where
it failed before, and unlike `assertTrue` it narrows nothing. The lane building the fix asked whether those 49 join
it; the orchestrator answered yes so the lane could go on, before anything was published, and asked Benjamin to
confirm. Does the fix write them as `assertFalse(…)`?

## Answer

Benjamin chose "Keep assertFalse"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Keep assertFalse.** The same shape as the guard decision, with behaviour kept. The step 11 sweep clears about
  220 of the ledger's 611 places.
- **Take it out.** The 49 places stay in the ledger for the reviewed sweep of a later goal, or for hand work.

## Reversing it

A new answered decision that supersedes this one, before the sweep runs.
