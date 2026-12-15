---
type: Decision
title: "A support case is opened for the stuck stage Worker"
date: 2026-12-15
state: answered
decides: goals/better-auth-plugins#9
chose: benjamin
asked: dialog
options:
  - "Open a support case"
  - "Retry daily, no case"
  - "Leave it locked"
recommended: "Open a support case"
answer: "Open a support case"
---

# A support case is opened for the stuck stage Worker

I chose; the agent recommended the same.

## Question

The `auth-integration` stage was [stood up for my live sign-ins](2026-12-15-the-integration-stage-is-stood-up-now-for-the-live-sign-ins.md)
of [step 9](../PLAN.md). When the lane removed it, Cloudflare refused to delete the site Worker: HTTP 500 with error
`10013` on every attempt from 18:12 to 18:40 UTC on 2026-12-15, on the deletion and on switching off its route (the
last Ray is `a6a793918f749181-MSP`). The lane reported the Neon project, the D1 database, the Hyperdrive
configuration and the model Worker deleted, and put the site Worker behind a Cloudflare Access application with no
allow policy. A second session read the stage's page and its session endpoint at 18:41 UTC and both answered 302 to
Access. What should happen to the Worker next?

## Answer

Open a support case. An agent files a Cloudflare support case on the preview account with the Worker's ID and the
Ray IDs, asking Cloudflare to remove it, with no change to billing. The Worker stays behind Access and the stage's
Alchemy state is kept until Cloudflare answers. If the dashboard's sign-in stops the agent, it asks me for that one
sign-in.

## Rationale

The refusal is an error on Cloudflare's side that half an hour of retries did not clear, and only Cloudflare can
remove a Worker its own API will not delete. The stage's name cannot be used again while the Worker exists, and
[step 18's hosted proof](2026-12-15-the-stripe-test-key-is-handed-over-in-a-private-card.md) runs on that stage.

- **Rejected: Retry daily, no case.** It leaves the stage's name unusable for days on the hope that the error clears.
- **Rejected: Leave it locked.** A Worker nobody can remove would be kept for good and named at the goal's close.

## How to reverse

Withdraw the case, and record a new decision to keep the Worker locked or to retry without Cloudflare's help.
