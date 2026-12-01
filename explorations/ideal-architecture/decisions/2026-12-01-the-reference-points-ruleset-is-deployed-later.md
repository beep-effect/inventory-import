---
type: Decision
title: "The reference point's ruleset is deployed later"
date: 2026-12-01
state: answered
---

Step 4 of [reference-grade](../../../goals/reference-grade/PLAN.md) merged the ruleset "reference point" into
`packages/infra/src/GitHub.stack.ts` (#479). It is live only once the GitHub stack is deployed, which is mine. Until
then, CI moves the branch `reference` forward only, but nothing refuses a person's push to it. Asked by dialog on
2026-12-01. I chose against the recommendation.

- Question: how is the stack's deploy handled?
- Answer: "Deploy later". Step 4 stays `doing`, waiting on my deploy. The agent neither deploys nor pushes to
  `reference`.
- The agent recommended: "I'll deploy it now", then one push to `reference` tried and its refusal written down, which
  would close step 4.
- Rejected as well: deploying it with step 3's merge queue after the move to beep-effect.
- Where: `goals/reference-grade/PLAN.md`, step 4.
- Reverse: deploy the stack now (`bunx alchemy deploy packages/infra/src/GitHub.stack.ts --stage prod`).
