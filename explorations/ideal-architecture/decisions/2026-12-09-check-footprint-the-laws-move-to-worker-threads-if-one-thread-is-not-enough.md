---
type: Decision
title: "The one-process laws move to worker threads if one thread leaves the warm check well above its target"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Worker threads, shared reads"
  - "Cache it on its inputs"
  - "Accept what one thread gives"
recommended: "Worker threads, shared reads"
answer: "Worker threads, shared reads"
decides: goals/check-footprint#16
---

Step 16 first runs the laws of `ledger-laws:check` side by side in their one process. There only their file reads,
git calls and child tools overlap; their parsing shares one JavaScript thread. On the worker the task ran at 74% of
one core for 638 s over 25 laws, so the gain may be small.

I chose that if the measured gain leaves the warm check well above its 45.4 s target, step 16 spreads the laws over
worker threads, as many as the run's width, each with its own cache of the files it reads. That amends
[step 9's decision](2026-12-04-check-footprint-which-uncached-laws-are-reopened.md) from one reading of the tree to
one reading per thread; the laws stay uncached and each still prints under its own name. It is built on CI and
measured on the workstation on December 11. The agent recommended the same.

Turned down:

- **Cache it on its inputs.** It reverses step 9's "never cached" for these laws, and helps a warm check but not a
  one-file `check:changed`.
- **Accept what one thread gives.** It leaves the warm check slower than before the goal began.
