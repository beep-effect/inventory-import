---
type: Decision
title: "The /system/status changes wait for version 2 of the API document, together"
date: 2026-12-01
state: answered
---

**Decision:** 2 findings in the published /system/status document (Api.contract.ts:61 and :117). AiStatus says whether AI is on in three ways (available, provider 'none', an empty routes list). AiCheck names the model twice and types answeredBy wider than it ever returns. Fixing either breaks outside callers. When? Held by the package quality loop; shortlist round 5 ([shortlist](../goals/package-quality-loop/shortlist.md), "AI status API").

**Answer:** Batch in version 2. Both changes go out together in one version bump, so callers take one break. Nothing changes today, and the redundancy harms no one. I chose; the agent recommended the same.

**Why:** Outside callers take one break, not two, and the redundancy harms no one today. Rejected: Change now (Bump the document now for these two alone); Leave for good (Keep both shapes as published).

**Where:** `apps/inventory/src/api/v1/Api.contract.ts:61`, `apps/inventory/src/api/v1/Api.contract.ts:117`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
