---
type: Decision
title: "The both-ways comparison covers the latest fifty merges"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection#3
options:
  - "The latest 50 merges"
  - "The latest 20 merges"
  - "A week of merges"
recommended: "The latest 50 merges"
answer: "The latest 50 merges"
---

# The both-ways comparison covers the latest fifty merges

## Question

How many merges of history must the both-ways comparison cover before a law may run by file? The first 20 merges
compared gave 9 on which the laws ran by file; the other 11 touched the CLI, a manifest or `bun.lock` and ran whole
both ways.

## Answer

Benjamin chose "The latest 50 merges"; the agent recommended the same (dialog, 2026-12-09).

A law joins the by-file list on a recorded comparison over the latest 50 merges, run again when a law joins. It
takes about four hours on tbk-worker.
