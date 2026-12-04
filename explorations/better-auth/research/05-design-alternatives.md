---
type: Research
title: "Thirty design candidates and three migration proofs"
description: "Five isolated ADHD frames, scored and grouped, followed by three independent focus passes checked against Inventory's existing behavior."
---

# Design alternatives

The design question was how to bring human sign-in, enterprise provisioning and external clients to a two-Worker application while preserving the records people already rely on. Five isolated generators each offered six candidates. The frames below are auditor (A), on-call engineer (O), logistics (L), newcomer (N) and one-hour budget (H). Scores are novelty, viability and fit out of ten. The shortlist uses 35%, 40% and 25% respectively. These are design judgments. Product behavior still needs Benjamin's decision.

| Angle | Candidate | Frame | N/V/F |
| --- | --- | --- | --- |
| Evidence at a boundary | Record the membership version used for each write | A | 7/6/8 |
| Evidence at a boundary | Compare enterprise setup docs with provider registrations | A | 8/8/9 |
| Evidence at a boundary | Show which slices have observed a People change | O | 6/5/7 |
| Evidence at a boundary | Attach permission diagnostics to staged SSO and OAuth journeys | O | 7/8/9 |
| Evidence at a boundary | Give each slice a read-only recovery check | O | 5/8/7 |
| Evidence at a boundary | Carry a correlation ID from provider change into Activity | L | 7/7/8 |
| Evidence at a boundary | **Derive setup addresses from each stage and compare with provider readbacks** | L | 8/10/10 |
| Evidence at a boundary | Use a resettable practice tenant for the setup guide | N | 7/7/7 |
| Evidence at a boundary | Exercise the address contract with local outputs and a Distilled test layer | H | 7/9/9 |
| Enterprise lifecycle | Require proof of both accounts before an explicit link | A | 6/8/9 |
| Enterprise lifecycle | Keep a directory-source deactivation marker across SSO sign-ins | A | 8/7/9 |
| Enterprise lifecycle | Apply deactivations promptly and hold ambiguous grants by tenant | O | 8/7/9 |
| Enterprise lifecycle | Keep conflicting roster labels out of automatic matching | L | 7/7/8 |
| Enterprise lifecycle | Show one timeline for sign-in, role change and removal | N | 8/7/8 |
| Enterprise lifecycle | Exercise two enterprise issuers with the same email | H | 7/9/9 |
| Enterprise lifecycle | **Retry an open review with its original session after SCIM deactivation** | H | 9/9/10 |
| Existing people's work | Recover an expired invitation after reverification | O | 6/8/7 |
| Existing people's work | Map old organization URLs to replacement IDs | L | 6/5/6 |
| Existing people's work | **Keep a pre-upgrade import and People bookmark across the change** | N | 9/9/10 |
| Existing people's work | Resume an authorized deep link to an import row after sign-in | N | 6/8/8 |
| Existing people's work | Accept an invitation when the old and new identity IDs differ | H | 7/6/7 |
| Credentials and attribution | Bind a machine grant to its installation, sponsor and audience | A | 8/8/9 |
| Credentials and attribution | Give machine credentials one tenant, audience and permitted operation | L | 7/8/9 |
| Credentials and attribution | Show each import integration and its responsible person in People | N | 8/7/8 |
| Credentials and attribution | Compare cookie and token access against one product operation | H | 6/8/8 |
| Billing | Record billing authority separately from the initiator | A | 7/8/8 |
| Billing | Preview and replay a single verified provider event | O | 7/7/8 |
| Billing | Keep failed entitlement updates by provider event ID | L | 6/8/8 |
| Billing | Link a seat charge to the roster event that caused it | N | 8/6/7 |
| Billing | Replay a webhook after an organization slug change | H | 7/9/8 |

## Shortlist and focus passes

1. **Stage addresses.** Derive a public origin from the stage plan and actual Worker attachment. Combine that origin with the application routes to produce callbacks, issuer, SCIM and webhook addresses. Attach the available evidence to each value, distinguishing configured, returned by a provider GET, externally reachable, and exercised through a protocol. An IdP's own issuer belongs to its connection. The risk is publishing a plausible URL for the wrong environment or one hidden behind Cloudflare Access. Start with one staging domain/Worker comparison and read-only HTTPS probe. Variations include workers.dev attachment checks, callback drift reporting and a stage-specific copyable setup guide. Defer any D1 manifest table until a consumer needs persistence.
2. **Removal during review.** Seed one person in two organizations on the selected transactional test stack. Use the existing session to open a review, perform directory deactivation for one organization, then retry a read and confirm from that tab. Check that no inventory write occurred, another member can still resolve prior attribution and the person can still act in their other organization if policy permits. The risk is an operation trusting stale membership or treating organization removal as global account deletion. Start by extending the current removal regression through the existing path, then substitute the actual SCIM entry point. Variations include event retries, the first write after the removal commit and a stale tab after an organization switch. [Current membership regression](../../../apps/inventory/test/server/MemberStillIn.slow.test.ts)
3. **★ Upgrade a person's unfinished work.** Create an unfinished import under the old version, keep its IDs, browser profile and People bookmark, then reopen both after applying the candidate migrations. Exercise the session on both Workers and check that a second tenant cannot open the draft. The generated idea also included a pending invitation. The current People page adds an existing account by email and has no invitation-link journey, so use that existing membership in the baseline and test a pending invitation starting with the first release that supports it. A stable ID is insufficient if a new reader loses unsynced edits or binds it to a different member. Start by saving one old-version fixture with an unsynced edit. Variations include mixed Worker versions, old browser storage, and invitation expiry after the new feature ships. [Current People behavior](../../../docs/auth.md)

## Traps

- Remapping every organization ID creates a permanent compatibility burden. The app already shares Better Auth organization and member rows. Try preserving keys before planning aliases.
- Exposing receipts at every boundary would duplicate synchronous reads. Record an event where a real asynchronous handoff or audit requirement exists.
- A locally signed arbitrary JWT proves neither production provider issuance nor authorization. Drive a real token exchange for the first supported client.
- A generated callback string and a mock provider response do not establish registration. Only record a successful provider operation or protocol journey as such.
- A seat-charge projection presumes a pricing decision, and an always-on synthetic journey may send messages or incur charges. Use test-mode providers for those proofs.

One further question for shaping the work is whether a tenant administrator could verify a complete setup with a synthetic member before their first employee signs in.
