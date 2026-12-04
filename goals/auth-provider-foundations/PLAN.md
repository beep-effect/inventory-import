---
type: Plan
title: "auth-provider-foundations, plan"
description: "Implementation order and evidence for the isolated store trial, cross-Worker revocation and the first controlled email sign-in."
---

# Plan

The [SPEC](SPEC.md) defines acceptance. Every step starts as `todo`. The source baseline, local schema checks and OpenAPI probe from the exploration are research evidence. The provider trial begins with step 1.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Refresh the two Worker constructors, Access authority, Drizzle migrations and Alchemy pin. Inventory features supplied by the vendor tarballs. Bring in matching Neon/Drizzle provider dependencies where required. Describe and test the dedicated stage's origin, synthetic D1/Neon parent, Hyperdrive, sender and binding visibility. Show ordinary previews still take only their existing inputs. | Nothing | done |
| 2 | In a local disposable database, exercise the actual PostgreSQL driver transaction callback with the pinned SCIM plugin. Compare requested and generated schema with the intended declarations, prove transaction rollback and send a successful scoped directory request through the intended Worker route. | 1 | done |
| 3 | Put a synthetic upgrade fixture through the site and model Worker. Resolve user and member IDs, compare the saved draft and Activity rows, and prove repeat migration. Establish the handoff from SCIM state to the one Access authority and document how subsequent traffic fails closed when a handoff is pending. | 2 | done [evidence](history/2026-12-03-access-handoff.md) |
| 4 | Run deactivation while the original session and live review remain open. Exercise both organizations, a duplicate event, restart during the cross-store write, refused post-removal confirm, audit retention and rollback including the revocation record. A violation returns the design to the exploration. | 3 | in progress, [session scope returned for decision](../../explorations/better-auth/research/06-scoped-deactivation.md) |
| 5 | Add email delivery at the Access boundary, with a stand-in locally. Restrict OTP sign-in to existing approved accounts. Test successful redemption, expiry, double use, unknown addresses, refusal wording and Worker log redaction before external delivery. | 1 | done ([history](history/2026-12-03-local-email-code.md)) |
| 6 | Benjamin and the deployment operator confirm the integration hostname, accounts, permitted cost, controlled mailbox, operator and teardown scope. Through the approved deploy route, reconcile the dedicated stage and check provider state, uncached membership reads and sending readiness. Record nonsecret resource identifiers and the second plan/apply result. | 1–5 and hosted authority | todo |
| 7 | On that stage, perform SCIM provision/deactivation and the two-organization, two-Worker proof through ordinary public and private routes. Deliver and redeem one real email OTP through the browser. Record observed state before and after, review the measurements, and retire temporary grants and resources according to the approved disposition. | 6 | todo |
| 8 | Report each acceptance result, failures and costs. Bring the evidence to Benjamin for an adopt, revise or stop decision. A later goal handles production migration or further feature groups. | 7 | todo |

## Verification at implementation time

Run `bun run beep app auth schema --check` and `bun run db:make-migrations -- --check` against the existing relational side, add an equivalent PostgreSQL drift and rollback test, then run the relevant Access host and site/model Worker tests, then the repository’s changed and full gates as the work lands. Add regression cases at the gateways named in the [current access report](../../explorations/better-auth/research/01-current-access.md). Record the signed-out and signed-in browser results, provider API readbacks and actual delivery separately. Steps 1–5 run locally, including a real PostgreSQL transaction. Steps 6–7 use the agreed hosted integration environment.

Step 4 has returned the session scope decision to the exploration. The current pin invalidates Northline's session when Prairie disables its last SCIM source. Step 6 depends on Step 4 and the operator inputs listed above.
