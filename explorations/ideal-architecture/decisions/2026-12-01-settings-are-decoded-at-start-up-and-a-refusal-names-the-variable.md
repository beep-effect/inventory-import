---
type: Decision
title: "Settings are decoded at start-up and a refusal names the variable"
date: 2026-12-01
state: answered
governs:
  - packages/infra/src/internal/deployment.ts#Workflow
---

**Decision:** 9 findings where a setting is accepted at start-up and fails later, for example infra Stage.schema.ts:547: a collector address with port 65536 reaches Cloudflare and both Workers. A Turbo cache API with no scheme is written to GitHub (GitHub.stack.ts:285). Blank Cloudflare account ids fail late with a provider error (:149). CI='github' is read two ways (Inventory.stack.ts:195). A blank OpenRouter key fails start-up instead of turning AI off (OpenRouter.config.ts:50). An infinite model timeout is accepted (:89). PublicUrl accepts 'https://app.example?'. Namespace IRIs accept unparseable hosts. Which rule? Held by the package quality loop; shortlist round 6 ([shortlist](../../../goals/package-quality-loop/shortlist.md), "Settings").

**Answer:** Refuse at start, name it. Each setting is decoded at the boundary (URL parse, finite durations, a 32-hex account id, one CI reader using ReferenceCI's grammar, one PREVIEW_ACCESS reader), and a refusal names the variable. A blank OpenRouter key decodes to AI off. I chose; the agent recommended the same.

**Why:** A bad setting fails where it is read, naming itself, never later at Cloudflare or GitHub; a blank OpenRouter key means AI off, not a failed start. Rejected: Leave as is (Bad settings keep failing later, far from their cause).

**Where:** `packages/drivers/better-auth/src/BetterAuth.config.ts:24`, `packages/drivers/openrouter/src/OpenRouter.config.ts:50`, `packages/drivers/openrouter/src/OpenRouter.config.ts:89`, `packages/foundation/modeling/vocabulary/src/Model.schema.ts:764`, `packages/infra/src/Stage.schema.ts:547`, `packages/infra/src/GitHub.stack.ts:285`, `packages/infra/src/Inventory.stack.ts:195`, `packages/infra/src/GitHub.stack.ts:175`, `packages/infra/src/GitHub.stack.ts:149`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
