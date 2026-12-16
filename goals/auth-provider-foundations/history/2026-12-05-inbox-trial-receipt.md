---
type: History
title: "Email sign-in on the dedicated inbox stage"
description: "Delivery, browser redemption, negative cases, cost and teardown for the controlled Resend inbox."
---

# Email sign-in on the dedicated inbox stage

At 04:01:58 UTC on December 5, Dana redeemed a delivered code in the hosted sign-in form. The browser opened Prairie and People showed Dana. Its identity request returned the existing Prairie organization and membership. The dedicated stage ran commit `15fa612fd7605cebf5726f9fb52a8b3ff08f6e33`. The same commit passed the hosted Preview and all eight email-code regression cases, including refusal for an unverified account holding the correct code. The two-store upgrade regression passed in 6.74 seconds. [Preview](https://github.com/beep-effect/inventory-import/actions/runs/47475666666/job/145534391843) · [Hosted regressions](https://github.com/beep-effect/inventory-import/actions/runs/47475666665/job/145534490518)

## Deployment and readback

Alchemy planned 12 resources and 23 binding changes in the preview account. The first private model upload hit Cloudflare's startup CPU limit after the trial stores had been created. Reapplying the same stage resumed the partial deployment and succeeded. The next apply reported no changes and returned identical identifiers. The live readback verified the public site, the private model binding, both Workers' shared D1 and uncached Hyperdrive connection, and the Neon child of the synthetic parent. The preparation command verified the two synthetic identities. [Operator procedure](2026-12-04-hosted-trial.md)

| Resource | Provider identifier |
| --- | --- |
| Site Worker | `inventory-website-auth-integration-w3ztwnuzmqqgthb5` |
| Private model Worker | `inventory-modelworker-auth-intnzdmv52xz5gngl7fd6nl5brd` |
| D1 roster | `1f6d69f6-d592-44a2-9858-4c1e0aa7bf44` |
| Hyperdrive | `15559167738940a78b664d41f2a06938` |
| Neon project | `autumn-bonus-54273853` |
| Parent and child branches | `br-weathered-frog-bc4x3mzr` and `br-spring-hill-bcaem9vn` |

The site used a public Workers address. The existing Resend domain already had verified sending and receiving. Alchemy created a domain-scoped sending credential. Only the site Worker received it and the fixed recipient. The operator used separate authority to read messages addressed to the synthetic mailbox. The trial required no live DNS change. [Sender decision](../../../explorations/better-auth/decisions/2026-12-04-resend-for-hosted-inbox.md)

## Inbox and signed-in browser

| Observation | Result |
| --- | --- |
| Request and arrival | The browser's send request returned HTTP 200 at 04:01:50 UTC. Resend recorded the incoming message at 04:01:51.245. The operator read the message and checked its recipient, sender, subject and six-digit code. |
| Browser redemption | Selecting **Sign in with code** returned HTTP 200 at 04:01:58.100. The browser showed Prairie and People showed Dana. Its identity request returned HTTP 200 for `mem_dana` in `org_prairie`. |
| Reuse | A fresh request without the browser session submitted the redeemed code. It returned HTTP 400 with `INVALID_OTP`. |
| Expiry | Resend recorded a fresh message at 04:02:08.528 UTC. The operator submitted its code 314.5 seconds after the request. With the hosted clock running normally, the endpoint returned HTTP 400 with `OTP_EXPIRED`. |
| Unknown address | The request returned HTTP 200 with the same success body as the approved address. A read from the live Neon child counted zero users for the unknown address and one verified `usr_dana` for the controlled address. |

The shared browser’s paste did not fill all six digits. The successful observation used a fresh Chromium profile and the site's normal form. The browser received the code through the operator's one-time paste. The earlier [access trial](2026-12-05-access-trial-receipt.md) measured directory removal and the independent Northline session on its own deployment.

## Data ownership and rollback

PostgreSQL owns Better Auth users, sessions, directory records and the revision of each directory assignment. D1 owns Inventory memberships, saved reviews, items and Activity. The site accepts a directory change into PostgreSQL first. The consumer applies that revision through People and acknowledges it in PostgreSQL. Both Workers check the current revision and current membership before acting. A pending revision closes access until reconciliation. The hosted regression interrupted the acknowledgement, replayed the removal and observed a single removal record. Restoring the D1-backed application still denied the removed membership. [Upgrade and rollback proof](2026-12-03-access-handoff.md) · [Native transaction and schema proof](2026-12-03-local-scim-postgres.md)

For a future migration, create and verify the isolated auth store first, preserve the existing identity and membership IDs, enable the current-membership check on both Workers, then enable the directory writer. On rollback, complete pending removals and preserve their D1 tombstones before routing back to the old reader. The synthetic test exercised a retained review and the old reader; a production cutover still needs representative production-shaped upgrade evidence and its own decision. The [access receipt](2026-12-05-access-trial-receipt.md) gives the read, write and subscription timings and their sample counts. The visual behavior of an already-open review after refusal remains unmeasured.

## Usage and cleanup

The Resend account reported five sent messages and five received, including the browser clipboard retries and the expiry check. That used 10 of 100 daily and 10 of 3,000 monthly units. Neon reported the free organization. Cloudflare returned 121 account billing rows for November 25 through December 25. Those rows have no stage or Worker identifier from which to calculate the trial's incremental price. [Permitted cost](../../../explorations/better-auth/decisions/2026-12-04-allow-metered-inbox-trial.md)

Alchemy deleted the 12 dedicated resources and removed 23 bindings. At 04:07:58 UTC, provider reads for both Workers, D1, Hyperdrive, both Neon branches and the dedicated project each returned HTTP 404. The scoped sending key was absent from Resend. The preview account and free Neon organization remained accessible, and the existing Resend domain remained verified for sending and receiving.
