---
type: Decision
title: "architectural-boundaries gets a session; change-taxonomy waits for ci-plan"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "architectural-boundaries only"
  - "Both explorations"
  - "Neither for now"
recommended: "architectural-boundaries only"
answer: "architectural-boundaries only"
---

Question: which idle exploration gets a session?

Answer: I chose architectural-boundaries only. The agent recommended the same.

Why: change-taxonomy's job renames change CI's required checks, and ci-plan is changing CI's job layout now. Shaping
change-taxonomy before ci-plan lands would rename checks that are about to move. architectural-boundaries touches
neither.

Rejected: "Both explorations" starts change-taxonomy against a job layout still in flux. "Neither for now" leaves
architectural-boundaries idle with nothing blocking it.

Reverse: record a new decision; change-taxonomy is given a session by one once ci-plan has landed.
