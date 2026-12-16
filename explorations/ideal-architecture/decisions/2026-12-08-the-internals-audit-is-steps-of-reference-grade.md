---
type: Decision
title: "The internals audit is steps of reference-grade"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Our packages laid out as Effect's source is"
  - "A reading of Effect's internals for ideas"
  - "Already covered, drop the line"
recommended: "Our packages laid out as Effect's source is"
answer: "Our packages laid out as Effect's source is"
decides: goals/reference-grade
---

# The internals audit is steps of reference-grade

I chose; the agent recommended the same.

## Question

My list says "Effect style internals audit". Which audit is meant? The use of Effect's modules is already audited
(`bun run beep effect-idioms`, and the goals `alchemy-uptake` and `effect-filter-idioms`).

## Answer

Each package's inside is compared with how Effect lays out its own source (a public module over `internal/`, dual
functions, type ids, doc blocks, names), and the places where ours differs are listed. The audit and what follows
from it are steps of the goal [reference-grade](../../../goals/reference-grade/SPEC.md). No new goal is opened.

## Rationale

`reference-grade` already aims at a repository that other projects' agents read as the example, so the audit has
its owner. A reading of Effect's internals for techniques we do not use is research for the knowledge-base packet,
when its turn comes.

## How to reverse

A new decision that gives the audit a goal of its own, or that strikes the line.
