---
type: Decision
title: "A weekly report and an issue keep the line"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
options:
  - "A weekly report and an issue"
  - "A check on each new task"
  - "Both"
  - "Nothing standing"
recommended: "A weekly report and an issue"
answer: "A weekly report and an issue"
---

# A weekly report and an issue keep the line

## Question

Once the line of [check-relevance](../../../goals/check-relevance/SPEC.md) is met, what keeps it met as checks are added?

## Answer

Benjamin chose "A weekly report and an issue"; the agent recommended the same (dialog, 2026-12-09).

The nightly workflow runs the report once a week and opens, or comments on, one issue when the week is over the line, naming the jobs and tasks that caused it. Nothing is blocked.

## Rationale

A refusal of a new task without inputs stops one cause and says nothing of a week's number; Benjamin did not choose it, alone or with the report. With nothing standing, drift is found only by another audit like report 05.

## How to reverse it

A new decision that removes the weekly step from the nightly workflow.
