---
type: Decision
title: Shape a repeatable verification suite around the first trials
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Build a repeatable verification suite"
  - "Probe more SDK features first"
  - "Prioritize whole-screen trials"
recommended: "Build a repeatable verification suite"
answer: "Build a repeatable verification suite"
---

# Shape a repeatable verification suite around the first trials

## Question

Which direction should the exploration pursue after the first paired trials?

## Answer

I chose a repeatable verification suite. Shape a first goal around the proven checks and decide
which belong in CI versus browser QA.

## Rationale

The agent recommended the same. The [trials](../research/02-paired-browser-trials.md) showed how
to distinguish four independent defects. Keeping these examples repeatable gives us a way to
verify future changes. Broader SDK experiments and whole-screen trials can follow without
delaying the first suite. The choice of enforcement remains open.

## How to reverse it

Supersede this decision to prioritize broader SDK research or whole-screen trials first.
