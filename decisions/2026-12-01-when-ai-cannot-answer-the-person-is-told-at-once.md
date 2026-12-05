---
type: Decision
title: "When AI cannot answer, the person is told at once and in the right words"
date: 2026-12-01
state: answered
governs:
  - packages/catalog/contract/test/AiUnavailable.test.ts
  - packages/drivers/openrouter/src/internal/plan.ts
---

**Decision:** 7 findings on what the person is told when AI cannot answer, for example OpenRouter.test.ts:836: the quota test uses a transport production does not, so in production an 'insufficient quota' 429 is retried three times as busy and the person waits. With AI_ENABLED false and no key, the admin is asked for a key (OpenRouter.schema.ts:186). A malformed provider reply crashes instead of giving the usual AI-unavailable sentence (plan.ts:178, OpenRouter.service.ts:109). A requested model whose name starts like a fallback's is reported as a fallback (plan.ts:183). AiUnavailable says a bad answer is not retryable, while its sentence says 'try again' (AiUnavailable.rejection.ts:38). Apply? Held by the package quality loop; shortlist round 3 ([shortlist](../goals/package-quality-loop/shortlist.md), "AI off words").

**Answer:** Apply as proposed. Quota counts as refused and AI unavailable is said at once, tested on the production transport. Turning AI off takes precedence over a missing key. Malformed replies get the bad-answer sentence. An exact primary match wins. The description says a bad answer may be retried. I chose; the agent recommended the same.

**Why:** A quota refusal no longer keeps the person waiting through three retries, turning AI off never asks for a key, and a malformed reply gets the usual sentence instead of a crash. Rejected: Keep quota as busy (Apply the rest, but keep retrying a quota 429 as busy); Decide one by one (Each of the 7 comes back as its own question).

**Where:** `packages/drivers/openrouter/test/OpenRouter.test.ts:836`, `packages/drivers/openrouter/test/OpenRouter.test.ts:836`, `packages/drivers/openrouter/src/OpenRouter.schema.ts:186`, `packages/drivers/openrouter/src/internal/plan.ts:178`, `packages/drivers/openrouter/src/OpenRouter.service.ts:109`, `packages/drivers/openrouter/src/internal/plan.ts:183`, `packages/catalog/contract/src/Answer/AiUnavailable.rejection.ts:38 (domain call now packages/catalog/domain/src/Answer/Answerer.port.ts:131)`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
