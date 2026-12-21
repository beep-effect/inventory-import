---
type: Decision
title: "Choose eligible accounts within each model tier"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Try eligible accounts by headroom within each tier, then the next model. Neon falls to Astra for efficiency work. Wait for reset only after all eligible routes are spent"
  - "Wait for the preferred model on efficiency work. Use the remaining ladder for general work"
  - "Stop and report when the first model is unavailable. Require a manual choice"
recommended: "Try eligible accounts by headroom within each tier, then the next model. Neon falls to Astra for efficiency work. Wait for reset only after all eligible routes are spent"
answer: "Try eligible accounts by headroom within each tier, then the next model. Neon falls to Astra for efficiency work. Wait for reset only after all eligible routes are spent"
decides: goals/agent-routing
superseded_by:
  - "explorations/account-pool/decisions/2026-12-21-the-last-claude-tier-is-opus-5-6#the model id of the last Claude tier"
---

# Choose eligible accounts within each model tier

## Question

How should a new launch handle a missing, incompatible or limited route?

## Answer

For general work try `gpt-6.3-astra` (`reasoningEffort` medium), `gemini-pro-orchestrator-neon` on `antigravity`, `claude-fable-5-2` (`effort` medium), then `claude-opus-5-5` (`effort` high). For [efficiency work](2026-12-14-efficiency-leads-with-neon.md) swap only the first two. Prefer the most remaining allowance within a tier. Skip absent, incompatible and spent routes. Wait for the earliest reset only when every eligible route is spent. Report an empty compatible set.

## Rationale

Waiting on Neon when Astra can run would stall workers without Antigravity. Asking on each limit defeats automatic selection. This governs new launches. The [server order](2026-12-09-a-spent-account-falls-to-its-vendor-then-credits-then-the-other-vendor.md) still governs running threads.

## How to reverse

Change the tier order and exhaustion cases together in a new decision.
