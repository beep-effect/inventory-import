---
type: Decision
title: "Launch agent-loop Step 3 rollout and keep federated-knowledge held for brief review"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Launch goals/agent-loop Step 3 rollout and hold federated-knowledge until you read BRIEF.md — Deploy the agent-loop Worker binding and dankserver systemd timer/service for Step 3, while keeping explorations/federated-knowledge (the last active exploration and the only 12 unconfirmed delegated decisions) paused until you review its brief."
  - "Graduate explorations/federated-knowledge now (confirming BRIEF.md and all 12 delegated choices) and launch both it and agent-loop Step 3 — Record your confirmation of the 12 unconfirmed decisions, seed/start the @inventory/knowledge-domain pilot, and deploy agent-loop Step 3."
  - "Graduate explorations/federated-knowledge now (confirming BRIEF.md and all 12 delegated choices) and hold agent-loop Step 3 — Start the @inventory/knowledge-domain pilot without deploying the dankserver/Worker weekly loop yet."
  - "Hold both for now — Leave agent-loop Step 3 un-deployed on dankserver and keep explorations/federated-knowledge awaiting your brief review."
recommended: "Launch goals/agent-loop Step 3 rollout and hold federated-knowledge until you read BRIEF.md — Deploy the agent-loop Worker binding and dankserver systemd timer/service for Step 3, while keeping explorations/federated-knowledge (the last active exploration and the only 12 unconfirmed delegated decisions) paused until you review its brief."
answer: "Launch goals/agent-loop Step 3 rollout and hold federated-knowledge until you read BRIEF.md — Deploy the agent-loop Worker binding and dankserver systemd timer/service for Step 3, while keeping explorations/federated-knowledge (the last active exploration and the only 12 unconfirmed delegated decisions) paused until you review its brief."
superseded_by:
  - "explorations/federated-knowledge/decisions/2026-12-15-benjamin-confirms-the-twelve-choices-and-the-packet-graduates#federated-knowledge held until Benjamin reads BRIEF.md"
  - "explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped#the launch of agent-loop step 3"
---

# Launch `agent-loop` Step 3 rollout and keep `federated-knowledge` held for brief review

I chose; the agent recommended the same.

## Question

Two other unblocked items remain: [goals/agent-loop](../goals/agent-loop/PLAN.md) Step 3 (code is merged, awaiting Cloudflare `AGENT_LOOP` Worker and `dankserver` systemd rollout) and [explorations/federated-knowledge](../explorations/federated-knowledge/README.md) (zero open design questions; awaits Benjamin's read of [BRIEF.md](../explorations/federated-knowledge/BRIEF.md) and confirmation of 12 delegated choices). Which should we act on?

## Answer

Launch goals/agent-loop Step 3 rollout and hold federated-knowledge until you read BRIEF.md — Deploy the agent-loop Worker binding and dankserver systemd timer/service for Step 3, while keeping explorations/federated-knowledge (the last active exploration and the only 12 unconfirmed delegated decisions) paused until you review its brief.

## Rationale

`goals/agent-loop` already has its Step 1 choices and implementation merged on `main`, so rolling out the `AGENT_LOOP` Worker binding and `dankserver` systemd timer unblocks Step 3 without new design changes, while honoring [the graduation hold decision](../explorations/federated-knowledge/decisions/2026-12-10-graduation-waits-for-benjamin-to-read-the-brief.md) keeps the twelve delegated `federated-knowledge` choices unconfirmed until Benjamin reads its brief.

- **Rejected — Graduate explorations/federated-knowledge now (confirming BRIEF.md and all 12 delegated choices) and launch both it and agent-loop Step 3:** Would graduate and confirm twelve delegated choices before Benjamin has read [BRIEF.md](../explorations/federated-knowledge/BRIEF.md).
- **Rejected — Graduate explorations/federated-knowledge now (confirming BRIEF.md and all 12 delegated choices) and hold agent-loop Step 3:** Same premature graduation while leaving `agent-loop` un-deployed.
- **Rejected — Hold both for now:** Unnecessarily stalls `agent-loop` Step 3 operational rollout.

## How to reverse

Record Benjamin's confirmation of [explorations/federated-knowledge/BRIEF.md](../explorations/federated-knowledge/BRIEF.md) and its twelve delegated choices to graduate `federated-knowledge`, or stop the `agent-loop` systemd units via [goals/agent-loop/PLAN.md](../goals/agent-loop/PLAN.md).
