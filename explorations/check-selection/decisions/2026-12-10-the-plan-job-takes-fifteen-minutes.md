---
type: Decision
title: "The plan job takes fifteen minutes when it runs the first-stage laws"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "15 minutes"
  - "10 minutes"
  - "20 minutes"
recommended: "15 minutes"
answer: "15 minutes"
decides: goals/check-selection#2
---

Question: Step 2 puts the first-stage laws inside the `plan` job on pull requests (merge groups, pushes and nights keep
the 5-runner `laws` matrix). What timeout should `plan` have?

Answer: Benjamin chose "15 minutes"; the agent recommended the same (dialog, 2026-12-10).

`plan` keeps `timeout-minutes: 15`, matching the current `laws` runner timeout. Warm pull requests finish in 1–3
minutes, while cold root-law changes have headroom without hiding hangs.

Reverse: change `timeout-minutes` on `plan` in `.github/workflows/ci.yml`.
