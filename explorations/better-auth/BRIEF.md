---
type: Brief
title: "Better Auth adoption"
description: "A provider-first sequence for sign-in, enterprise directories, external clients and commercial integrations, with proof and migration boundaries."
---

# Better Auth adoption

## Problem

A person can sign into Inventory and act as a member of an organization. The requested methods add several ways to identify a person, external clients that act under grants, and providers that deliver messages or report commercial events. Some plugin defaults write records Inventory already owns. SCIM needs a database capability its current adapter cannot provide. [Current access](research/01-current-access.md) · [Feature coverage](research/03-plugin-coverage.md)

## Appetite

The first goal is `auth-provider-foundations`. It ends with evidence from one isolated auth-store trial and one delivered sign-in code. Benjamin selected [Neon with Hyperdrive and Cloudflare Email](decisions/2026-12-03-neon-and-cloudflare-email.md), a [dedicated integration stage](decisions/2026-12-03-dedicated-auth-integration-stage.md) and [an existing approved account](../../decisions/2026-12-03-first-email-otp-existing-account.md). This round hands back an [implementation-ready goal](decisions/2026-12-03-provider-goal-is-the-handoff.md). Resource allocation, the controlled destination and the cost of the hosted proof are operations for a subsequent authorized implementation.

## Sketch

The infrastructure package declares resources and Worker bindings by stage. Runtime provider calls live behind drivers. Access owns public sign-in journeys, identity linking, tenant provisioning policy and mapping an external credential into a current actor. The driver speaks Better Auth and the app composes it. Catalog continues to decide who may act on a specific import. Usage and a possible billing slice decide what a subscription buys. Dub attribution needs a named event, destination and permitted data. [Provider inventory](research/02-provider-foundations.md)

The approved Access model assigns organization membership to Organization and Member objects and closes SDK membership writes when that model takes over. The current People adapter makes its own atomic D1 changes and writes audit history. A raw team, SSO or SCIM role update cannot become another writer by enabling a plugin. Where the plugin lacks a supported integration seam, keep that operation unavailable until a tested adapter or an explicit superseding decision exists. Decisions 20–22 and the open founding decision 21a belong to the originating packet. [Alchemy Domain decisions](../alchemy-domain/DECISIONS.md)

## Rabbit holes

- Splitting storage makes consistency across the identity transaction, product membership, and historical foreign keys a design obligation. A directory connector alone cannot prove immediate revocation on an open review.
- Issuer, callback, passkey relying-party ID and preview hostnames have different permanence requirements. Changing an RP ID after enrollment needs a credential transition.
- SAML POST callbacks, directory requests and signed webhooks reach different trust boundaries from a browser form. Exercise each protocol's route, method and authentication with the site's actual router. Preserve the origin guard on ordinary writes.
- Teams, custom grants and the existing three-role ordering need an explicit authorization model. A second global admin role or an API key must not inherit customer access implicitly.

## No-gos

Publishing production provider registrations, changing real memberships, contacting customers or enabling billing awaits an agreed deployment scope. Keep authentication secrets and personally identifying fields out of stack outputs, docs, traces and replay fixtures. Preserve the recorded development and preview account policy. Test utilities belong to the test construction.

## Map

The first row is the [provider foundations goal](../../goals/auth-provider-foundations/SPEC.md). Later rows preserve the entire request, with each independent gate named.

| Candidate | First result and gate |
| --- | --- |
| Provider foundations | Extend the [stage stack](../../packages/infra/src/Inventory.stack.ts) and its tests. Generate stage-specific public addresses, identify which registrations can be reconciled and verify a controlled staging delivery. NET-NEW transactional auth trial and provider receipts. Gate on one real provider response and the chosen store passing the transaction, rollback, retry and membership tests. |
| Personal sign-in | Extend [Access host configuration](../../packages/access/host/src/AuthOptions.config.ts) and [browser sign-in](../../packages/access/web/src/Access/Auth.browser.ts). Add one email OTP journey with approved admission, recovery and delivery. Run old-session and two-organization fixtures. Then add username, phone, 2FA, passkeys, social providers, Turnstile, translated errors and session UX in independently testable increments. Preserve the existing HIBP policy. |
| Enterprise access | Reconcile the People model, SCIM and SSO provisioning with the existing membership decisions. Exercise the same user in two organizations through OIDC or SAML, provisioning, removal and a still-open review. NET-NEW tenant setup, verified domains, team and custom-permission administration. |
| External callers | Benjamin chose OAuth/MCP-only JWT signing and a [registered read-only MCP client](../../decisions/2026-12-03-read-only-mcp-first.md) that lists one organization’s items. NET-NEW issuer metadata, consent, grant and resource adapters. Use one resource-bound read, then prove revocation before adding device flow, CIMD, API keys, agent credentials or handoff tokens. [Issuer options](research/04-issuer-and-api-reference.md) |
| API reference and test scaffolding | Extend the [local Scalar page](../../apps/inventory/src/server/App.layer.ts). Select either generated document and send a request to the right base. Prove test helpers are absent from the production graph. |
| Billing and attribution | NET-NEW entitlement and attribution contracts, stable organization reference, Stripe test-mode webhook replay and Dub test event. Decide who pays, which events leave Inventory and who may change billing before enabling either provider in a real tenant. |

## Deferred decisions and their triggers

| When | Decision to settle | Reason it can wait |
| --- | --- | --- |
| Before hosted provisioning | Choose the controlled mailbox, stable integration hostname, account entitlements, spending boundary, operator and cleanup date. | Local work and synthesis need no provider account access. No live allocation is part of this handoff. |
| After the isolated trial | Accept, change or reject the split store based on the measured failure, lag, rollback and recovery cases. | Production database ownership and data cutover require evidence. |
| Before enterprise launch | Settle external subject matching, org founding (existing open 21a), deactivation of the last admin, group/team mapping and the supported SSO/SCIM lifecycle. | The trial uses an already linked synthetic member and a second active admin. It can prove transactions and denial without deciding every onboarding rule. |
| Before personal-auth rollout | Choose SMS provider and countries, recovery and 2FA policy, passkey RP ID, account linking, username rules and the customer-facing signup modes. | The first email proof is for one existing approved account. |
| Before exposing new product or commercial authority | Decide the operator roster and impersonation policy, team scope and grant precedence, unattended principals, billing owner and entitlement model, and which attribution data may be sent to Dub. | Each changes who can act on real tenant data or what leaves Inventory. None is required to establish provider feasibility. |
| Before opening the external API | Agree consent text, scopes, session handoff use, key expiry/rotation, CIMD transport and grant revocation for the first read-only MCP client. Decide whether API consumers also need one downloadable combined OpenAPI file. | The client and JWT purpose are settled. Broader registry, API-key and device support follow the first end-to-end grant. |
