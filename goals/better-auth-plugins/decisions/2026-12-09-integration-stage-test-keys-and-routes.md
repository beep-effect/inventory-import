---
type: Decision
title: "The integration stage serves Turnstile's test keys and the plugin routes"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Test keys and routes"
  - "Keep the real widget"
  - "Ask per step"
recommended: "Test keys and routes"
answer: "Test keys and routes"
decides: goals/better-auth-plugins#4
governs:
  - apps/inventory/cli/src/commands/Auth/AuthTrial.command.ts
  - apps/inventory/cli/src/commands/Auth/TrialStageDb.task.ts
  - packages/infra/src/Inventory.stack.ts
---

# The integration stage serves Turnstile's test keys and the plugin routes

**Question.** How does a workflow command drive steps 2 and 5 to 17 on the integration stage, when the real Turnstile
widget stops every scripted request and the plugin routes are not served there?

**Answer.** Benjamin delegated the choice to the orchestrator, which chose "Test keys and routes". On the integration
stage only, the trial serves Cloudflare's always-pass Turnstile test keys and the plugin routes: OpenAPI, teams, admin,
OAuth and MCP, and API keys. A workflow command can then drive steps 2 and 5 to 17. HIBP stays on there for the
password routes.

**Conditions.**

- Both switch on from the integration stage's own config, never by default.
- A test or a law proves that a staging or production config carrying the test site key or the trial routes is
  refused.
- The admin and API-key routes on the stage act on seeded test accounts only.

The implementation is left for a later lane.

**Not chosen.** "Keep the real widget" would leave the scripted steps unable to pass the challenge, so they would have
no hosted evidence. "Ask per step" would put the same question to Benjamin once for every step.
