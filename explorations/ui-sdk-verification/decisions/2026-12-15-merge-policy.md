---
type: Decision
title: Require names, keyboard and agent refusal while reporting geometry separately
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Gate names, keyboard and agent refusal first"
  - "Gate all four fixture checks"
  - "Start with advisory runs"
recommended: "Gate names, keyboard and agent refusal first"
answer: "Gate names, keyboard and agent refusal first"
---

# Require names, keyboard and agent refusal while reporting geometry separately

## Question

Which checks should block a merge in the first goal?

## Answer

I chose to gate names, keyboard and agent refusal first. Run all four automatically. Report geometry
separately and validate it against real styled screens in browser QA before making it required.

## Rationale

The agent recommended the same. The [paired trials](../research/02-paired-browser-trials.md)
demonstrated distinct failures. Making everything advisory would let three demonstrated regressions
through. Making everything required would give a center hit on a minimally styled fixture more weight
than the evidence supports. Existing screen standards continue to apply.

## How to reverse it

Record a superseding decision to change the required set. For geometry, bring results from styled
screens, including a known clean state and a deliberately clipped comparison.
