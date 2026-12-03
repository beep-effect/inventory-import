---
type: Decision
title: "A trial in a worktree comes before any setup on main"
date: 2026-12-03
state: answered
reversal: "Open a setup pull request without the trial's numbers."
---

Question: whether Traits is set up on `main` now or tried first, given nothing was installed or run and three things are not verified: that it installs under bun 1.4.4's hoisted linker on node 22, how often its findings are right, and what a check costs.

Answer: a trial in a worktree, then decide. Install there only, write about six traits, and check files whose answer is known from git history. A research report counts hits, misses and false alarms by hand, cost and time a check, and whether a second run agrees. Only the report is merged. "I chose; the agent recommended the same."

Rationale: adoption is decided on counted findings. Rejected: setup on `main` now, where every session would call a paid checker whose error rate nobody has counted.
