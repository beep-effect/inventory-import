---
type: Decision
title: "Every failure is said in the app's own words, and a missing code chunk offers Reload"
date: 2026-12-01
state: answered
governs:
  - packages/access/web/src/Access/AuthWords.rules.ts
  - packages/kernel/src/Actor.context.ts#requireRole
  - packages/drivers/better-auth/src/BetterAuthClient.schema.ts#BetterAuthRefused
  - packages/drivers/better-auth/src/BetterAuthClient.schema.ts#BetterAuthClientNotLoaded
  - packages/drivers/better-auth/src/BetterAuthClient.service.ts#betterAuthClient
---

**Decision:** 12 findings where a failure reaches the person in the wrong words, for example ui file-upload.tsx:512, which shows a thrown Error.message as is (so do the grid's clipboard and row toasts). Better Auth's own text is shown on the sign-in screen (BetterAuthClient.service.ts:34), and a blank one shows nothing (authWords.ts:19). An agent refused for its role gets no next step (Actor.context.ts:55). The search-length refusal names a column 'undefined' (TableView.test.ts:179). An interrupted organization create says 'Something went wrong' (SignIn.screen.tsx:76). After a deploy, a missing code chunk says 'Try again', which cannot work, in four places (Session.atoms.ts:64, ResultStep.screen.tsx:173, ReviewRegion.atoms.ts:624, BetterAuthClient.service.ts:110). One rule? Held by the package quality loop; shortlist round 3 ([shortlist](../goals/package-quality-loop/shortlist.md), "Failure words").

**Answer:** App words, Reload for chunks. Every failure shows an app-owned sentence with its cause logged. A missing chunk says a newer version is out and offers Reload. The agent refusal adds 'Do this yourself to continue.' Better Auth refusals map by code to app sentences, keeping wrong-password only if it already meets the standard. I chose; the agent recommended the same.

**Why:** The person always reads a sentence they can act on: never a raw error message, a blank, a column named undefined, or a Try again that cannot work. Rejected: Keep provider text (Fix the raw Error.message, chunk and blank cases, but keep showing Better Auth's own sentences); Decide one by one (Each of the 12 comes back as its own question).

**Where:** `packages/foundation/ui-system/ui/src/components/file-upload.tsx:512`, `packages/foundation/ui-system/ui/src/components/data-grid/data-grid-features.ts:1864`, `packages/foundation/ui-system/ui/src/components/data-grid/use-data-grid.ts:278`, `packages/drivers/better-auth/src/BetterAuthClient.service.ts:34`, `packages/access/web/src/internal/authWords.ts:19`, `packages/kernel/src/Actor.context.ts:55`, `packages/catalog/domain/test/TableView.test.ts:179`, `packages/access/web/src/SignIn.screen.tsx:76`, `packages/access/web/src/Session.atoms.ts:64`, `packages/catalog/web/src/ResultStep.screen.tsx:173`, `packages/review/src/ReviewRegion.atoms.ts:623-634`, `packages/drivers/better-auth/src/BetterAuthClient.service.ts:110`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
