---
type: Decision
title: "The entry points merge without waiting for the rest of the baseline"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Queue it now"
  - "After the baseline"
recommended: "Queue it now"
answer: "Queue it now"
decides: goals/check-footprint#4
---

I chose that the pull request of step 4 (a bare vitest run starts four workers; the root `test`, `lint` and `build`
go through the runner) is taken off `hold` and queued at its green head, without waiting for the baseline's last
cases. The agent recommended the same.

It had been held so that `main` stood still under the baseline. The baseline's cases run from their own worktrees at
a fixed commit, so what they measure does not change when `main` moves; only a push case fetches `main` as its base,
and one measured after this lands is checked against a slightly newer `main`. No data is touched.

Turned down: holding it until the baseline was recorded. As it went, the baseline's runs ended minutes after the
answer, with the push of code and two pushes at once not yet measured.
