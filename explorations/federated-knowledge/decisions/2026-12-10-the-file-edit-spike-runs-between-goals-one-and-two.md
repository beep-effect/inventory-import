---
type: Decision
title: "The file-edit spike runs between goals 1 and 2"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Between goals 1 and 2"
  - "Before goal 1"
  - "Inside goal 2"
recommended: "Between goals 1 and 2"
answer: "Between goals 1 and 2"
---

# The file-edit spike runs between goals 1 and 2

I chose; the agent recommended the same.

## Question

When does [the file-edit spike](2026-12-10-the-file-edit-path-gets-a-bounded-spike.md) run? It turns one draft
file about T-17 into one `SubmitProposal` or one named refusal.

## Answer

After goal 1 has built the commands and before goal 2 starts, in memory, with no server.

## Rationale

The spike then runs against real commands, and goal 2's CLI can include proposing from a file or leave it out on
evidence ([research 21](../research/21-files-lane-kimi-adversary-and-fit.md)).

## Rejected options

- **Before goal 1**: delays goal 1 and tests against commands that do not exist yet.
- **Inside goal 2**: commits goal 2's scope before the spike has said whether the path is worth it.

## How to reverse

A new decision that moves the spike, if goal 1's commands change shape late.
