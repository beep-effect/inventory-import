---
type: Decision
title: Require small fault-injection trials before recommending checks
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Run small fault-injection trials"
  - "Replay known regressions"
  - "Keep this phase research-only"
recommended: "Run small fault-injection trials"
answer: "Run small fault-injection trials"
---

# Require small fault-injection trials before recommending checks

## Question

What evidence should the exploration require before recommending a check?

## Answer

I chose small fault-injection trials. Compare clean and deliberately broken examples in both the kit
and app, including one visual defect. Record what each check catches and misses.

## Rationale

The agent recommended the same. Holding the fixture steady and changing one thing lets us tell
whether a check responds to the intended defect and whether it also complains about the clean case.
Historical defects can inspire realistic trials but can be hard to isolate. Reading source alone
cannot establish what a check actually catches.

## How to reverse it

Supersede this decision in the packet if another kind of evidence should qualify a check.
