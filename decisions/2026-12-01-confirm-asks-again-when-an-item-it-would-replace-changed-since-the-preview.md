---
type: Decision
title: "Confirm asks again when an item it would replace changed since the preview"
date: 2026-12-01
state: answered
governs:
  - apps/inventory/src/server/Models.service.ts#ImportCommandsOverCatalog
  - apps/inventory/test/server/ConfirmReplaceChanged.slow.test.ts
  - packages/catalog/domain/src/Confirm/ConfirmDigest.rules.ts#confirmPicture
---

**Decision:** Confirm builds its write plan from one read (`reviewOf`) and guards the commit with another (`judged`), so an item edited on the Items page between the preview and Confirm can be overwritten by "Replace by SKU" without a word. What Confirm does when an item it would replace changed since the preview. Held by the package quality loop (catalog-domain), shortlist round 1 ([shortlist](../goals/package-quality-loop/shortlist.md)).

**Answer:** Ask again first. Confirm refuses and shows the refreshed review, naming each item that changed, and nothing is written until the person sees what they would overwrite. I chose; the agent recommended the same.

**Why:** The person decides; a newer edit is never overwritten silently. The item revisions read for the plan go into the commit's atomic guard, so the check and the write agree. Rejected: keep the newer item and name it kept; overwrite and name it; leave as is.

**Where:** `packages/catalog/domain/src/Import/Imports.handler.ts:975` (the confirm's `imports.commit`, its `read` guard), on `main` at 16b14fe6. Not built yet.
