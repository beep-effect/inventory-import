---
type: Decision
title: "One of the loop's pull requests is open at a time"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-loop#1
options:
  - "One"
  - "Three"
  - "Five"
recommended: "One"
answer: "One"
---

I chose one. The agent recommended the same. While one of the loop's pull requests is open, a run opens none and
says so.

Single runs mislead ([report 02](../research/02-the-field.md)). With one at a time, each pull request's outcome rows
are its own, so settling reads one change rather than a mix. Three or five would blur which change moved the numbers,
and give me more to read.
