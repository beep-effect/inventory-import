---
type: History
title: "Existing sessions through a directory role change"
description: "Two local Worker handlers share a D1 membership decision while Better Auth moves to PostgreSQL."
---

# Existing sessions through a directory role change

Run `bun run --cwd apps/inventory test:slow test/server/ScimUpgrade.slow.test.ts test/server/ScimPostgres.slow.test.ts` as an ordinary Linux user. The upgrade test uses workerd D1 and a disposable PostgreSQL cluster. It calls the site HTTP handler and the private model Worker's HTTP handler in process. The model uses its own Better Auth session reader and the D1 Catalog stores. [Executable upgrade](../../../apps/inventory/test/server/ScimUpgrade.slow.test.ts)

## What survives the copy

The old site signs Dana in twice and selects Northline for the second session. The trial copies five users, five credential accounts and two sessions, retaining their identifiers and the site's cookie signing settings. The copy and its completion record commit together on PostgreSQL. A repeat inserts zero rows. A later repeat also leaves an ended Northline session closed. Run this copier against an offline synthetic source. The destination and the directory bindings must be ready before admitting requests. [Account copy](../../../apps/inventory/test/server/support/scim/upgrade.ts)

The before-and-after D1 snapshots contain eight memberships, two drafts, one import batch, one file chunk, one saved decision, one decision history entry, one Activity entry and one item. The retired reviewer's membership retains its ID and historical attribution. People, current session, open imports and Activity return the same data through the old and upgraded site. Both model configurations return Dana's saved “Keep brackets” decision at change 3 through the original cookie. [Legacy fixture](../../../apps/inventory/test/server/support/scim/legacy.ts)

## When access closes and reopens

D1 Access owns the organization's membership, role and Activity. PostgreSQL owns credentials, sessions, directory subjects and the requested role change. For this trial an operator binds a connection, organization and directory subject to an existing user and member before accepting directory requests. A request with Dana's email and an unbound subject gets 403. The bound subject links to Dana with a different directory email. [Directory connection decision](../../../explorations/better-auth/decisions/2026-12-03-directory-connection-acts.md)

| Point in the handoff | What the trial observed |
| --- | --- |
| Before the role request | The Prairie cookie resolves the original admin member and reads the saved model decision. |
| After SCIM commits the viewer assignment | The requested revision exceeds the applied revision. D1 still says admin. The site returns 401 for identity and open imports. The model refuses the review read with `NotSignedIn`. Dana's separate Northline session still resolves her Northline viewer membership. |
| After Access applies the change | The existing People handler commits the viewer role and its Activity entry together in D1. The consumer acknowledges that revision in PostgreSQL. The site resolves the same Prairie member as viewer, and the model reads the same saved decision. |
| After replay | The acknowledged revision stays current. Exactly one `RoleChanged` entry names the Prairie directory connection. |

The SCIM callback advances the requested revision in the same native transaction as the directory change. The consumer locks the binding, resolves its unlinked connection actor and target within the organization, and calls the ordinary People handler. Reads consult the primary PostgreSQL binding and the D1 member. A pending revision, an unmapped assignment or a role mismatch withholds access. A failed PostgreSQL read returns a storage error. The test explicitly pauses and invokes the consumer to observe both sides of the handoff. [Handoff and read guard](../../../packages/access/host/src/DirectoryHandoff.adapter.ts)

This proof covers locally issued sessions and subsequent HTTP requests. Step 4 owns directory deactivation, the already-open subscription, an attempted confirmation after removal, and restart and rollback across the two stores. Hosted bindings, production cutover and background job scheduling have separate acceptance work. [Goal plan](../PLAN.md)

## Scoped session removal and recovery

At `149fadaea`, the hosted PostgreSQL upgrade test passed in 5.03 seconds. Prairie’s existing cookie lost access on both Workers. Its open subscription ended before delivering the next update and its Confirm request returned 401 with the inventory snapshot unchanged. Northline’s pre-existing cookie still worked. A failed PostgreSQL acknowledgement after the D1 removal, followed by replay and a duplicate directory event, preserved the member tombstone and one removal audit row. The restored D1 site still refused the old Prairie cookie. The test also exercised explicit account-wide session revocation. [Hosted test output](https://github.com/beep-effect/inventory-import/actions/runs/47282762928/job/144872510843) · [Regression](../../../apps/inventory/test/server/ScimUpgrade.slow.test.ts)

On `49b85da73`, the hosted slow job passed after executing the checked-in branch migration in deployment order. The two-Worker upgrade and recovery case passed in 5.73 seconds, and all eight email-code cases passed in 2.00 seconds. No hosted account or mailbox was used by that job. [Hosted test output](https://github.com/beep-effect/inventory-import/actions/runs/47290267393/job/144896713759)
