---
type: Decision
title: "knowledge-app is seeded now and built after the month"
date: 2026-12-18
state: superseded
chose: benjamin
asked: dialog
decides: goals/knowledge-app
options:
  - "Seed now, build after the month"
  - "Build now, skip the month"
  - "Release lane, no seed yet"
recommended: "Seed now, build after the month"
answer: "Seed now, build after the month"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped"
---

# knowledge-app is seeded now and built after the month

I chose; the agent recommended the same.

## Question

Goal 2 (`knowledge-surfaces`) finished on 2026-12-18. The plan puts a month of real use between goal 2 and goal 3
([plan](../design/06-build-vendor-and-phased-plan.md#the-month)). How does goal 3 proceed?

## Answer

`goals/knowledge-app` is written now, with "the month's measures exist" as its start gate. No screen of
`apps/knowledge` is built before the month ends.

## Rationale

The month's queue age and minutes per ruling decide whether a cap is needed
([D18](2026-12-09-the-review-load-is-measured-before-it-is-capped.md)), and the paired run's twenty tasks are drawn
from it. Building first would settle both on no real load.

## How to reverse

A new decision that starts goal 3's build before the month's measures exist.
