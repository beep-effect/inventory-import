---
type: Decision
title: "Try eligible credits after plans and Antigravity"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Use subscriptions and Antigravity first, then eligible credits in ladder order with exact model and effort. Skip unsupported routes"
  - "Keep all credits explicit-only. Automatic new launches use plans and Antigravity"
  - "Use credits within each tier after its plans, before changing models. Require exact model and effort"
recommended: "Use subscriptions and Antigravity first, then eligible credits in ladder order with exact model and effort. Skip unsupported routes"
answer: "Use subscriptions and Antigravity first, then eligible credits in ladder order with exact model and effort. Skip unsupported routes"
decides: goals/agent-routing
---

# Try eligible credits after plans and Antigravity

## Question

Where should credits enter new launches?

## Answer

Exhaust the eligible subscription and Antigravity ladder before a second pass in the same model order on credits. Require proven model and effort support on the actual adapter. OpenAI credits listing only 6.2 cannot stand in for 6.3. Console credits still use [grokc](2026-12-09-credits-run-through-grokc-never-the-claude-harness.md). Keep subscription-only jobs on subscriptions.

## Rationale

Using credits within a tier would spend them while plans remain. Manual-only use would leave eligible capacity idle. The [fourth pool](2026-12-09-openai-api-credits-are-a-fourth-pool-tonight.md) remains enrolled in its existing recovery position.

## How to reverse

Change the launch passes by decision. Changing server recovery also requires a separate fleet rollout.
