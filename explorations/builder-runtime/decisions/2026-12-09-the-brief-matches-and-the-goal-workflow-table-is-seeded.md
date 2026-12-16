---
type: Decision
title: "The brief matches, and the goal workflow-table is seeded from it"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "It matches"
  - "It matches, with changes"
  - "Not yet"
recommended: "It matches"
answer: "It matches"
---

# The brief matches, and the goal workflow-table is seeded from it

I chose; the agent recommended the same.

## Question

The [brief](../BRIEF.md) orders four goals for the runtime under an app builder (`workflow-table`, `app-history`,
`app-sandbox`, `kit-description`), leaves all domain design to another packet's brief, and launches nothing. Does it
match what I want, so the exploration graduates?

## Answer

It matches. The exploration graduates, and the goal [workflow-table](../../../goals/workflow-table/SPEC.md) is
seeded from the brief, not begun. The other three goals are seeded when their turn comes.

## Rationale

The brief follows the twelve decisions of this packet, and its paths and figures were read against the code. A
seeded goal is not a launched one: new goals enter
[one in, one out](../../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md), so
`workflow-table` starts only when an active goal has closed. Seeding the three later goals now would write
specifications against services and a kit that will have moved by the time they start.

## How to reverse

A new answered decision in this folder that supersedes this one.
