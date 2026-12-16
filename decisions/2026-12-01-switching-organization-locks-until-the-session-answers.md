---
type: Decision
title: "Switching organization locks the picker and writes until the session answers"
date: 2026-12-01
state: answered
governs:
  - apps/inventory/src/web/Shell/AppSidebar.component.tsx#OrganizationPicker
  - packages/access/web/src/Session/values/OrganizationSwitch.value.ts
  - packages/access/web/src/Session/Session.atoms.ts#switching
  - packages/drivers/better-auth/src/BetterAuthClient.service.ts
---

**Decision:** 7 findings about switching organization and signing in as another account, for example client Optimistic.atoms.ts:59: an edit still pending when the person switches is drawn on the new organization's screen. Its receipt can be sent with the new organization's reads (Model.atoms.ts:468). A session read already under way can unblock writes mid-switch (Session.atoms.ts:436). A second pick can land after the newer one (:688). An abandoned switch still completes (BetterAuthClient.service.ts:75). 'Sign in as' can sign the first account out, fail the second, and still say 'Still signed in as' the first (:728). Which rule? Held by the package quality loop; shortlist round 2 ([shortlist](../goals/package-quality-loop/shortlist.md), "Org switch").

**Answer:** Lock until the session answers. The organization picker is disabled and writes are blocked from the press until the session answers for the chosen organization. A pending edit stays with the organization it was made in. A failed 'sign in as' lands signed out. Nothing is written to the wrong organization. I chose; the agent recommended the same.

**Why:** Nothing is written to, or drawn on, the wrong organization, and a failed sign-in-as never claims the first account is still signed in. Rejected: Latest pick wins (A new pick cancels the earlier request and ignores its answer, with the same tagging of pending edits. More freedom, more states to get right); Leave as is (Edits can still show on, and leak into, the wrong organization).

**Where:** `packages/client/src/Optimistic.atoms.ts:59`, `packages/client/src/Model.atoms.ts:468`, `packages/access/web/src/Session.atoms.ts:436`, `packages/access/web/src/Session.atoms.ts:436`, `packages/access/web/src/Session.atoms.ts:688`, `packages/access/web/src/Session.atoms.ts:728`, `packages/drivers/better-auth/src/BetterAuthClient.service.ts:75`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
