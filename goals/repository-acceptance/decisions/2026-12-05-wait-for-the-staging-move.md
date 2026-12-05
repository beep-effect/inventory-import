---
type: Decision
title: Wait for the staging move before the hosted take-back rerun
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options: ["Wait for the move to finish", "One-off deploy of 56f6dd9ec now", "Count the local run as evidence for now"]
recommended: "Wait for the move to finish"
answer: "Wait for the move to finish"
decides: goals/repository-acceptance#7
---

I chose to wait for the staging move to finish. The agent recommended the same.

The take-back fix is on main, and the [gate receipt](../history/2026-12-05-step-7-takeback-gate.md) shows it working
locally at `56f6dd9ec`. Staging deploys stay off until the
[security audit's staging cutover](../../security-audit/PLAN.md#staging-cutover) is verified. Step 7 stays `doing`
until then. Once CI deploys a green main to the new staging, take back import `73e71670…` in Acceptance (test),
rerun the hosted import and take-back, and re-rate.
