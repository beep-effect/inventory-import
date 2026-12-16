---
type: Decision
title: "The design drops the thresholds nobody measured"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Drop them, measure first"
  - "Keep as marked guesses"
recommended: "Drop them, measure first"
answer: "Drop them, measure first"
---

# The design drops the thresholds nobody measured

I chose; the agent recommended the same.

## Question

[Research 25](../research/25-kinds-lane-gemini-what-decides-strictness.md) proposed numbers without measuring
them: a lesson recurs twice before it is proposed, dreaming builds on its own output at most two levels deep, and
review targets of 4, 24 and 72 hours.
[Research 29](../research/29-lane-gemini-is-gating-known-or-argued.md) withdraws them as uncalibrated. Keep or drop?

## Answer

Drop them. The design keeps the rule it had: record queue age and minutes per ruling from the first day, and set
limits after 30 days of real data.

## Rejected options

- **Keep as marked guesses**: a guess with a label still becomes the default.

## What this leaves open

Whether dreaming needs any depth limit before there is data. The decision that
[a pass does not act on another pass's proposals](2026-12-10-dreaming-writes-own-memory-and-proposes-the-rest.md)
stands.

## How to reverse

A new decision that sets a limit, citing the measurements.
