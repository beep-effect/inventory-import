---
type: Decision
title: "The review load is measured before it is capped"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Measure first, no caps"
  - "Caps from day one"
  - "Expiry only"
recommended: "Measure first, no caps"
answer: "Measure first, no caps"
---

# The review load is measured before it is capped

I chose; the agent recommended the same.

## Question

How is my review load bounded in the pilot, when twelve agent sessions may each propose blockers in one day?

## Answer

It is measured first. Queue age and minutes per decision are recorded from the first day, and grouping by source and probes shrink the queue. A cap comes only after a month of real load. There is no bulk accept.

## Rationale

Nobody has measured my real volume, and the one threshold the lanes cited is a vendor's case study of code review, so a cap of 25 or an expiry of seven days would be tuned on nothing ([report 07](../research/07-the-lanes-merged-and-checked.md), section 4.6).

## How to reverse

A new decision that sets a cap or an expiry, taken on the month's measurements.
