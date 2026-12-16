---
type: Decision
title: "The waste report is built first"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
options:
  - "The waste report"
  - "Root settings by task kind"
  - "Both at once, two lanes"
recommended: "The waste report"
answer: "The waste report"
---

# The waste report is built first

## Question

Which step of [check-relevance](../../../goals/check-relevance/SPEC.md) is built first? The workflows wait for ci-plan's plan job (its step 3b); the report and the root settings wait on nothing.

## Answer

Benjamin chose "The waste report"; the agent recommended the same (dialog, 2026-12-09).

The command that reads merged pull requests and prints, for each, the billed minutes in jobs and tasks the change could not fail, ranked by cause, is step 0. It records the week every later step is compared with.

## Rationale

The root settings table saves at once on a change like #1438, but before any week is recorded to compare it with. Two lanes at once have the same fault. The report saves nothing by itself and proves every step after it.

## How to reverse it

A new decision that reorders the plan; a step that changes a run's cost still merges only after the week before it is recorded.
