---
type: Research
title: "What happens to a second organization's session on deactivation"
description: "The SCIM 1.7.29 last-source rule and its effect on an independent D1 membership."
---

# Deactivation and a second organization's session

Dana has an active Inventory membership in Prairie and Northline, with a separate browser session open in each. Only Prairie manages her through SCIM. Step 4 requires Prairie to be able to revoke its own access while Dana can continue working in Northline. [Trial acceptance](../../../goals/auth-provider-foundations/SPEC.md)

## What the pinned packages do

Better Auth SCIM 1.7.29 computes the account's active state from its participating SCIM sources. A D1 membership has no entry in that set. Once the last source becomes inactive, the plugin invokes the application's identity reconciliation callback and then calls `deleteUserSessions(userId)`. In the trial's database-backed configuration Better Auth deletes sessions by user ID, across organizations. Keeping the Northline D1 membership intact cannot preserve its browser session. [SCIM identity reconciliation](https://github.com/better-auth/better-auth/blob/v1.7.29/packages/scim/src/identity.ts) · [Better Auth session deletion](https://github.com/better-auth/better-auth/blob/v1.7.29/packages/better-auth/src/db/internal-adapter.ts)

The upgrade fixture now sends a normal Prairie SCIM user PATCH setting `active` to false. It checks the Northline cookie immediately before and after, the Prairie site and private model responses, the remaining PostgreSQL sessions and the independent Northline membership in D1. It also repeats the offline copy to check that neither ended session comes back. These assertions characterize the current pin. A passing test of this behavior still leaves the Northline continuity requirement open. [Two-organization fixture](../../../apps/inventory/test/server/ScimUpgrade.slow.test.ts)

## Decision returned to the exploration

The proposed revision keeps the existing user and member IDs. It gives organization-scoped directory connections a session policy that can revoke their organization's access without ending another organization's browser session. An explicit account-wide sign-out must still revoke all sessions. The trial would have to prove both operations and refusal on an already-open Prairie subscription before proceeding to the hosted stage.

Accepting a fresh Northline sign-in instead would change the signed continuity requirement. Stopping the trial would leave the existing D1-backed sign-in in service. Benjamin chose to [preserve Northline's session](../decisions/2026-12-04-preserve-other-organization-sessions.md). The hosted stage, delivery, cost and teardown have no results to record.
