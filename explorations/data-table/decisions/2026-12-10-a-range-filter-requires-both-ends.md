---
type: Decision
title: "A range filter requires both ends"
date: 2026-12-10
state: answered
decides: goals/data-table#7
chose: orchestrator
asked: delegated
options:
  - "Keep as built: a range needs both ends (single-ended bounds use <, <=, >, >= in the Filter menu)."
  - "Allow open-ended ranges in the range control."
recommended: "Keep as built: a range needs both ends (single-ended bounds use <, <=, >, >= in the Filter menu)."
answer: "Keep as built: a range needs both ends (single-ended bounds use <, <=, >, >= in the Filter menu)."
---

# A range filter requires both ends

A range filter (available on People `joined` and Result `row`) requires both lower and upper bounds before applying;
single-ended bounds are expressed with `<`, `<=`, `>`, or `>=` in the Filter menu.

The orchestrator, to whom Benjamin delegated decisions while away, chose to keep this rule as built.

Rejected: allowing half-filled range controls, which duplicates the single-bound comparison operators already in the
Filter menu and complicates the toolbar pill's label.

To reverse: allow single-ended bounds in the range control and URL codec, in a new decision that supersedes this one.
