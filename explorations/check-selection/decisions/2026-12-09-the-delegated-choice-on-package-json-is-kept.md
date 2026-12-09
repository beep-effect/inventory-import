---
type: Decision
title: "The delegated choice of step 4 is kept: every package.json runs every job until a wider replay reads 0"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep it, replay wider"
  - "Ship it now, call it a flake"
  - "Keep it for good"
recommended: "Keep it, replay wider"
answer: "Keep it, replay wider"
decides: goals/check-selection#4
confirms:
  - "explorations/check-selection/decisions/2026-12-09-every-package-json-stays-on-the-run-everything-list-for-now"
---

Question: keep the choice the orchestrating session made for step 4 while I was away: a change to any
`package.json` keeps running every job for now?

Answer: I chose to keep it. The agent recommended the same.

Rationale: the narrower rule, a workspace's `package.json` running only that workspace and its dependants, replayed
to 1 red skipped (`two-reviewers` on #1341). It ships as its own change only when a replay over the last 200 pull
requests reads 0 by a rule and the nightly backstop is in `main`. Until then no red can be skipped on a reading by
hand.

Reverse: record a new decision replacing the choice.
