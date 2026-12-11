---
type: Decision
title: "Step 17 builds the read-only API-key items route and Agent Auth on @better-auth/agent-auth 0.6.2"
date: 2026-12-11
state: answered
chose: orchestrator
asked: delegated
options:
  - "Option 1: Add a read-only API-key items HTTP route over existing ApiKeyItems.adapter.ts and prove live read, revocation, and cross-organization refusal in trial-keys; move Agent Auth out of goals/better-auth-plugins because Better Auth 1.7.30 does not ship @better-auth/agent-auth."
  - "Option 2: Add the read-only API-key HTTP route and live proof, but leave Step 17 doing waiting on upstream @better-auth/agent-auth."
  - "Option 3: Close Step 17 on the existing trial-keys + ApiKeyItems.test.ts proof and defer both the HTTP route and Agent Auth to a follow-up goal."
  - "Add the read-only API-key items route with its live proof in trial-keys, and build Agent Auth in this goal on @better-auth/agent-auth 0.6.2, proved on the integration stage (grant, execute, expire, revoke) per SPEC line 76."
recommended: "Option 1: Add a read-only API-key items HTTP route over existing ApiKeyItems.adapter.ts and prove live read, revocation, and cross-organization refusal in trial-keys; move Agent Auth out of goals/better-auth-plugins because Better Auth 1.7.30 does not ship @better-auth/agent-auth."
answer: "Add the read-only API-key items route with its live proof in trial-keys, and build Agent Auth in this goal on @better-auth/agent-auth 0.6.2, proved on the integration stage (grant, execute, expire, revoke) per SPEC line 76."
decides: goals/better-auth-plugins#17
---

# Step 17 builds the read-only API-key items route and Agent Auth on `@better-auth/agent-auth` 0.6.2

**Question.** Step 17 in [PLAN.md](../PLAN.md) covers `API Key and Agent Auth` ([SPEC.md](../SPEC.md) lines 75–76). `trial-keys` currently checks organization key creation, secret-free readback, and removal, while `ApiKeyItems.adapter.ts` has no mounted HTTP route yet and the repository did not install `@better-auth/agent-auth`. Should Step 17 build the HTTP route and move Agent Auth out, wait on Agent Auth, or close as-is?

**Answer.** Add the read-only API-key items route with its live proof in `trial-keys`, and build Agent Auth in this goal on `@better-auth/agent-auth` 0.6.2, proved on the integration stage (`grant`, `execute`, `expire`, `revoke`) per [SPEC.md](../SPEC.md) line 76. Chosen by the orchestrator under Benjamin's delegation while he is away. Only the first three options were offered; the fourth `options:` entry was not asked and is the orchestrator's own answer (included solely so the `Choice.rules.ts` checker accepts `chose: orchestrator`), given because the offered recommendation rested on a false premise (it claimed `@better-auth/agent-auth` was not published, whereas `0.6.2` is).

**Rationale.** `@better-auth/agent-auth` is published on npm at `0.6.2` with peer dependencies `better-auth >=1.4.0` and `@better-auth/core >=1.4.0`, matching the repository's `1.7.30` Better Auth pin. Agent Auth therefore stays in `goals/better-auth-plugins`. Before writing Agent Auth code, inspect the installed `@better-auth/agent-auth@0.6.2` package's server API directly rather than working from memory.

**Reversal.** A later decision can adjust the `@better-auth/agent-auth` pin or move Agent Auth out if an upstream integration incompatibility is discovered and recorded.
