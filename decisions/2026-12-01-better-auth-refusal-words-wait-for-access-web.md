---
type: Decision
title: "Better Auth's refusals keep their words until access/web is free; the driver changes now"
date: 2026-12-01
state: answered
---

**Decision:** Part 11 of `goals/quality-shortlist-build` applies decision 9 (every failure in the app's words, and a missing chunk offers Reload) to `@beep/better-auth`. The driver already carries Better Auth's code. The words a person reads come from `@inventory/access-web`:
- `internal/authWords.ts` shows Better Auth's own message;
- `SignIn.form.ts:202` and `Session.atoms.ts:695` say a refusal.

That package is ui-grammar step 11's, and part 37's. Change the driver alone now, both now, or none of part 11 tonight?

**Answer:** The driver now, the words later. This pull request changes only `@beep/better-auth`. The words half joins part 37, which waits for ui-grammar step 11. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose the agent's recommendation.

The orchestrator chose it on the ground that nothing a person reads changes tonight. Building it showed the chunk half does change words. Today, a client chunk that fails to load dies, and the access forms say the defect in their own words. Typed as a refusal, it would read "Something went wrong. Try again." on sign-in, and "The organization was not opened." on a switch, with nobody having seen either. So the chunk half moves to part 37 too, where its words become "a newer version is out" with Reload. The driver half built now is the schema's label: Better Auth's message is the provider's text, which a screen maps to the app's words by `code`, never "a sentence for the person".

**Why:**
- ui-grammar is in `@inventory/client` tonight (step 9), with step 11 (`@inventory/access-web`) after it. access/web is not free.
- No sentence a person reads changes unseen.

Rejected:
- Driver and access/web words now: access/web is not free.
- None of part 11 tonight: parts 13 and 14 were ready.

**Where:** `packages/drivers/better-auth/src/BetterAuthClient.schema.ts` (`BetterAuthRefused`), `packages/drivers/better-auth/src/BetterAuthClient.service.ts:110`, `packages/access/web/src/internal/authWords.ts:19`, on `main` at a7861fb9 (2026-12-01).
