---
type: Decision
title: "workflow-table starts now"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/workflow-table
options:
  - "Both, api after #1546"
  - "workflow-table only"
  - "Neither until Dec 13"
recommended: "Both, api after #1546"
answer: "Both, api after #1546"
---

# workflow-table starts now

## Question

The goal `workflow-table` was seeded to start once an active goal had closed
([seeded](2026-12-09-the-brief-matches-and-the-goal-workflow-table-is-seeded.md)), and `form-element-decoding`
closed on 2026-12-10 (#1555). `better-auth-api` step 1 had no owner either. Claude lanes are capped until
2026-12-13, so new lanes run on Codex `gpt-6.2-sol` at medium effort. Which goals start?

- **Both, better-auth-api after #1546.** `workflow-table` starts now. `better-auth-api` step 1 starts once #1546
  (entra-sso), which changes the same `BetterAuth.layer`, has landed.
- **workflow-table only.**
- **Neither until Dec 13.**

## Answer

Both, api after #1546. I chose; the agent recommended the same. For this goal, that means it starts now, on a Codex
lane, at step 0 (reading the vendored Alchemy build).

## How to reverse

Stop the lane and set its open steps back to `todo`. Nothing reaches `main` except through its pull requests.
