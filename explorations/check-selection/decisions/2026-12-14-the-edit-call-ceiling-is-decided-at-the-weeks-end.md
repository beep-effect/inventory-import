---
type: Decision
title: "The edit call's ceiling is decided at the before week's end"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Decide at week's end"
  - "Raise memory to 3 GiB"
  - "Hold 1 GiB, cut the hook"
  - "Judge by the 95th"
recommended: "Decide at week's end"
answer: "Decide at week's end"
decides: goals/back-pressure#0
---

# The edit call's ceiling is decided at the before week's end

## Question

[Step 0's week so far](../../../goals/back-pressure/history/2026-12-14-step-0-week-so-far.md) shows DankStation's
edit calls at a 95th percentile of 3.5 s, under the 5-second ceiling. Of the 192 calls that recorded a peak, 10
passed 1 GiB, the highest at 2.33 GiB, all `claude-code` calls that passed. [PLAN](../../../goals/back-pressure/PLAN.md)
leaves a ceiling the record cannot hold to Benjamin. What should the call's ceiling be?

## Answer

Decide at the week's end. I chose; the agent recommended the same. The ceilings stay 5 seconds and 1 GiB as the
[SPEC](../../../goals/back-pressure/SPEC.md) writes them. On 2026-12-17 the question comes back to me with the full
week's numbers, beside step 0's report that step 3 waits for.

## Rationale

Only 192 of 1,172 calls carried a peak, and the record has no calls on three days of the week, so the share over
1 GiB is thin evidence.

- **Rejected for now: raise memory to 3 GiB, hold 1 GiB and cut the hook, judge by the 95th.** Each one settles a
  ceiling from a partial week.

## How to reverse

A new answered decision that sets the ceiling, once the full week is read.
