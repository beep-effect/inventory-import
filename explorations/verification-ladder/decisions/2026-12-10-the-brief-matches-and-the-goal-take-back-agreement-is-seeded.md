---
type: Decision
title: "The brief matches, and the goal take-back-agreement is seeded from it"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "It matches; seed the goal"
  - "Match, but start it now"
  - "Change the brief first"
recommended: "It matches; seed the goal"
answer: "It matches; seed the goal"
---

# The brief matches, and the goal take-back-agreement is seeded from it

I chose; the agent recommended the same.

## Question

The [brief](../BRIEF.md) names one goal: a take-back cut off between the model's write and D1's leaves the two
holding different answers and nothing says so. Its steps show that state first, then put the choice between saying
it and mending it to me, then build it with a slow test. Does it match, so the exploration graduates?

## Answer

It matches. The exploration graduates, and the goal [take-back-agreement](../../../goals/take-back-agreement/SPEC.md)
is seeded from the brief, not begun: it waits behind `goals/workflow-table` for a slot.

## Rationale

The brief follows the packet's decisions and trial 4's report, whose figures it repeats. A seeded goal is not a
launched one: new goals enter
[one in, one out](../../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md).

## How to reverse

A new answered decision in this folder that supersedes this one.
