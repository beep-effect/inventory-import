---
type: History
title: "Microsoft returned a different verified address for the same Prairie member"
description: "Three fresh Microsoft sign-ins reached one Inventory user, one Prairie viewer membership and one Microsoft account link."
---

# Microsoft address continuity on December 16

The [December 15 sign-ins](2026-12-15-integration-trial-social-hand-sign-in.md) established that
the approved Google account reached the same user through OAuth and One Tap, the unapproved
account was refused and a Microsoft work account could sign in. The remaining question was
whether a new address from Microsoft would keep the same person.

[Benjamin authorized a dedicated test member](../decisions/2026-12-16-use-a-dedicated-entra-member-for-the-address-check.md).
The isolated `auth-integration` deployment used revision `5fa0175a80acfe639da7ba935f404f9df2918e26`,
run `local-20261216-entra`, attempt 1. The trial seeded one verified Prairie viewer with no
Inventory password. The Entra account had no license or administrative role. The existing tenant
policy allowed a Temporary Access Pass. No policy or personal account settings changed.

## Live callbacks

Each attempt started in a fresh browser context. Each Microsoft callback returned HTTP 302 and
the browser showed Prairie. After each callback, a read-only PostgreSQL transaction checked the
user count, Microsoft account link, ID token claims and session owners. A D1 query checked the
member ID, organization and role. The addresses and tokens stay out of this receipt.

| UTC | Microsoft email claim | Inventory users | Microsoft links | Active sessions for the test member |
| --- | --- | ---: | ---: | ---: |
| Before sign-in | No callback yet | 10 | 0 | 0 |
| 11:43:24 | Original verified address | 10 | 1 | 1 |
| 11:44:35 | Original address still returned after Graph showed the new mail value | 10 | 1 | 2 |
| 11:45:45 | New verified address | 10 | 1 | 3 |

Only the test user's mail address changed between sign-ins. The final ID token's email matched
the new value and appeared in Microsoft's verified primary addresses. Its object ID matched the
original Entra object and the account's provider ID. The same account row linked all three
sessions to `usr_entra_member`. D1 retained the single `mem_entra_member` membership in
`org_prairie` with role `viewer`. The trial did not reseed the member after the address change.

## Cleanup

The operator blocked sign-in, revoked the test user's sessions, restored its original mail address
and removed the Temporary Access Pass. Entra showed no usable authentication methods. The
unlicensed test identity remains disabled for reuse.

The first deploy stopped at Hyperdrive because the preview credential lacked access. The agent
resumed the same deployment with a short-lived token scoped to the preview account. Alchemy
destroyed the stage and, at 11:48:03 UTC, `trial-removed` confirmed all seven recorded resources
absent. Both Workers, D1, Hyperdrive, both Neon branches and the Neon project matched the live
deployment record. A fresh Alchemy listing passed `trial-available`. The agent revoked the
temporary Cloudflare token.
