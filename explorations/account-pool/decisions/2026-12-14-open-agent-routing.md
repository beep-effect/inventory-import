---
type: Decision
title: "Open agent-routing under account-pool"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "goals/agent-routing under account-pool. Keep routing and recovery decisions together"
  - "goals/agent-routing under ideal-architecture. Make the rules repository-wide there"
  - "goals/agent-routing-migration under account-pool. Match the branch name"
recommended: "goals/agent-routing under account-pool. Keep routing and recovery decisions together"
answer: "goals/agent-routing under account-pool. Keep routing and recovery decisions together"
decides: goals/agent-routing
---

# Open agent-routing under account-pool

## Question

Where should the goal and its decisions live?

## Answer

Benjamin requested [agent-routing](../../../goals/agent-routing/SPEC.md) directly on 2026-12-14. Open the goal here without a new brief. He wants GPT 6.3 Astra medium first for general work, Gemini Neon Orchestrator first for efficiency work, then Claude Fable 5.2 medium and Claude Opus 5.5 high after both.

## Rationale

The account-pool decisions already explain who selects accounts and who handles recovery. A separate ideal-architecture log would split that history. The shorter name describes the policy after migration too.

## How to reverse

Move ownership by a new decision and update the goal’s `from` and citations together.
