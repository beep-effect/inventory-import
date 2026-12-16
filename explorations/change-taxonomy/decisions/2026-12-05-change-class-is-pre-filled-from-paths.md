---
type: Decision
title: "The Change-Class trailer is pre-filled from the changed paths; the author confirms it"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Pre-filled from paths"
  - "Author writes main class"
  - "No trailer, derive on read"
recommended: "Pre-filled from paths"
answer: "Pre-filled from paths"
---

# The Change-Class trailer is pre-filled from the changed paths; the author confirms it

## Question

Who writes the `Change-Class` trailer? The census found 65% of 4,920 commits touch two or more path classes, so one hand-written class loses most of what a commit did. ([research 04](../research/04-change-class-census.md#needs-benjamin))

## Answer

Benjamin chose "Pre-filled from paths"; the agent recommended the same (dialog, 2026-12-05).

`beep commits check` writes the class set derived from the changed paths; the author confirms it, and may add `doc-comment`, the one class paths cannot see.

## Rationale

The options and the counts behind them are in [research 04](../research/04-change-class-census.md#needs-benjamin).

## Reversing it

A new answered decision that supersedes this one, before a goal builds on it.
