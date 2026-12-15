---
type: Decision
title: "Credit DubLead.slow.test.ts and close Step 19 without a live Dub API run"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
decides: goals/better-auth-plugins#19
options:
  - "Credit DubLead.slow.test.ts and close Step 19 without a live Dub API run"
  - "Hold Step 19 open until a Dub Business plan is available"
  - "Drop Dub from goals/better-auth-plugins"
recommended: "Credit DubLead.slow.test.ts and close Step 19 without a live Dub API run"
answer: "Credit DubLead.slow.test.ts and close Step 19 without a live Dub API run"
---

# Credit `DubLead.slow.test.ts` and close Step 19 without a live Dub API run

I chose; the agent recommended the same.

## Question

Probing `MARKETING_DUB_TOKEN` (`beep-dev-secrets`, item `beep-marketing`) against Dub's API on 2026-12-14 returned
`200 []` on `GET /domains` and `GET /links`, `403` (`"Unauthorized: Need higher plan."`) on `GET /customers?limit=1`,
and `429` with `x-ratelimit-limit: 0` on `GET /events?event=leads&limit=1` and `GET /analytics?event=leads`. Dub
conversion and lead tracking require a Dub Business plan ($81–$90/mo). Should [step 19](../PLAN.md) credit
`packages/access/host/test/DubLead.slow.test.ts` and close without a live Dub API run, hold Step 19 open for a paid
plan, or drop Dub from the goal?

## Answer

Credit `packages/access/host/test/DubLead.slow.test.ts` and close Step 19 without a live Dub API run, recording the
Free-plan API block here and in [the Step 19 receipt](../history/2026-12-14-dub-slow-test-credit.md).

## Rationale

`packages/access/host/src/DubLead.config.ts` and `packages/access/host/test/DubLead.slow.test.ts` are landed and
passing in hosted CI, verifying the agreed payload
([click id and user id only](../../../decisions/2026-12-05-dub-receives-its-click-id-and-the-user-id-only.md)) and
refusal behavior. Upgrading Dub to a paid Business plan purely for a one-off live lead check conflicts with the no-paid-plan
rule.

## How to reverse

Record a new decision if a Dub Business workspace is provisioned later and run the live hosted `dub` event check.
