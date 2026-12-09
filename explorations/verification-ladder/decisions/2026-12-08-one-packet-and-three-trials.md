---
type: Decision
title: "One packet and three trials"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "One packet, three trials"
  - "One packet, census only"
  - "One packet per technique"
  - "Formal methods left out"
recommended: "One packet, three trials"
answer: "One packet, three trials"
superseded_by:
  - "explorations/verification-ladder/decisions/2026-12-09-trial-1-models-only-what-verify-leaves-out#a TLA+ model of confirm, take-back and reopen"
---

# One packet and three trials

I chose; the agent recommended the same.

## Question

The repository has nothing for five of the techniques in Lauren Tan's list: formal methods, property tests of a
screen, a generated verify skill, deterministic simulation, and evals of rules and skills. How is that work shaped?

## Answer

One exploration. It takes a census of every rung against the repository and my testing list, and it runs three
scratch trials: a TLA+ model of confirm, take-back and reopen, Bombadil on the import's screens, and a generated
verify skill. Goals are ranked from what the trials find.

## Rationale

A census alone would come back to me for a pick before anything was tried, and a ranking made without a trial rests
on what a tool's page says. A packet per technique opens four packets where the limit is two. Leaving formal methods
out saves the tool that costs most to learn, and leaves the import's rules for two presses at once checked by tests
alone; my decisions already state those rules, so the model has its source.

## How to reverse

A new decision that drops a trial or splits the packet. A trial that was run keeps its report.
