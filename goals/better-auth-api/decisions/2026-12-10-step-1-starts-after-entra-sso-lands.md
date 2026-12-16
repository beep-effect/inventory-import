---
type: Decision
title: "better-auth-api step 1 starts once #1546 has landed"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/better-auth-api#1
options:
  - "Both, api after #1546"
  - "workflow-table only"
  - "Neither until Dec 13"
recommended: "Both, api after #1546"
answer: "Both, api after #1546"
---

# better-auth-api step 1 starts once #1546 has landed

## Question

Step 1 had no blocker of its own and no owner. It rewrites `BetterAuth.layer`, which #1546
(`better-auth-plugins/entra-sso`) also changes, and #1546 was in the merge queue. Which goals start now?
([The same question](../../../explorations/builder-runtime/decisions/2026-12-10-workflow-table-starts-now.md) also
covers `workflow-table`.)

## Answer

Both, api after #1546. I chose; the agent recommended the same. Step 1 starts once #1546 is in `main`, taken by the
better-auth owner, on Codex `gpt-6.2-sol` at medium effort while Claude is capped. Two writers never touch
`BetterAuth.layer` at once.

## How to reverse

Start step 1 before #1546 lands, and merge `main` into it when #1546 does.
