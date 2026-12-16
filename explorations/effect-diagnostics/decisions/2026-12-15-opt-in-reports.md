---
type: Decision
title: What should the two judgment-heavy candidates deliver?
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - Opt-in reports for both
  - Existing traits and review examples only
  - Investigate enforceable subsets
recommended: Opt-in reports for both
answer: Opt-in reports for both
---

## Question

What should the two judgment-heavy candidates deliver?

## Answer

Implement both detectors as opt-in reports with examples and counterexamples. Findings never fail CI.

## Rationale

Examples alone cannot find new sites. A strict flag reader and a lossy filter can have the same shape, as can independent work and an ordered command sequence. Requiring a CI decision for both before delivery adds no proof of intent.

## Revisit

Only reopen if a later check can prove the relevant contract independently of intent.
