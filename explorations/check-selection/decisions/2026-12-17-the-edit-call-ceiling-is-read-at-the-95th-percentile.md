---
type: Decision
title: "The edit call's ceiling is read at the 95th percentile"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
options:
  - "Judge by the 95th"
  - "Hold both, cut the hook first"
  - "Raise to 8 s and 3 GiB"
  - "Measure one more week first"
recommended: "Judge by the 95th"
answer: "Judge by the 95th"
decides: goals/back-pressure#0
---

# The edit call's ceiling is read at the 95th percentile

## Question

On 2026-12-14 I left the ceiling of an edit call to
[the week's end](2026-12-14-the-edit-call-ceiling-is-decided-at-the-weeks-end.md). The
[full before week](../../../goals/back-pressure/history/2026-12-17-step-0-week.md) is now read: 5,622 calls on
DankStation, 5,664 ms at the 95th percentile against a proposed 5 seconds, and 163 of 4,642 recorded peaks at 1 GiB
or more against a proposed 1 GiB (95th percentile 791 MiB, 99th 2.08 GiB, highest 4.01 GiB). 149 of the 163 heavy
calls passed. What should the call's ceiling be?

## Answer

Judge by the 95th. I chose; the agent recommended the same. The ceilings stay 5 seconds and 1 GiB. Each is read at
the 95th percentile of the calls of one hook version, not at the single worst call. Step 2 starts now, and each law
it adds to the edit stage must keep that hook's 95th percentile under both.

## Rationale

A peak covers a batch of files and names no law, so the worst call can be neither attributed nor held. The memory
already holds at the 95th percentile. The time is 0.66 seconds over on a week of mixed hook versions, measured
before the hook's duplicate work was removed on 2026-12-16.

- **Rejected: hold both on every call and cut the hook first.** The comparison weeks would start at least a week
  later, against outliers the record cannot explain.
- **Rejected: raise to 8 seconds and 3 GiB.** Heavier calls beside every running session, to fit a tail and not
  the ordinary call.
- **Rejected: measure one more week first.** Step 2 and both comparison weeks would slip a week.

## How to reverse

A new answered decision that sets another ceiling or another reading of it.
