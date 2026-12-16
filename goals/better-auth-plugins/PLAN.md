---
type: Plan
title: "better-auth-plugins, plan"
description: "The slices that carry each requested Better Auth capability to hosted evidence, in the order their prerequisites allow."
---

# Plan

The [SPEC](SPEC.md) holds the capabilities and their acceptance checks. A step that waits on Benjamin names his decision; the run asks by dialog and carries on with the steps no answer changes.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Open the goal: compare every capability with `main`, the pins, open pull requests and other goals; give each an owner, an outcome and a check. | Nothing | done |
| 2 | Schema-free plugins on the composition both stores share: Last Login Method, i18n, Better Auth OpenAPI in the bundled Scalar page, and Test Utils confined to the test construction with a build refusal. | 1 | done [reference & screen checks](history/2026-12-11-integration-trial-baseline-receipts.md) |
| 3 | Pin the first-party plugin packages alongside Better Auth and check each against the reference tag. Make one plugin composition that the D1 and PostgreSQL constructions both read, with a PostgreSQL schema check beside the SQLite one. | 1 | done [pins & schema checks](history/2026-12-11-integration-trial-baseline-receipts.md) |
| 4 | The hosted proof stage: bring the dedicated integration stage back through Alchemy with PostgreSQL, Resend and [Turnstile test keys](decisions/2026-12-09-integration-stage-test-keys-and-routes.md), a harness that records a receipt, and a teardown readback. | 3 | done [stage & teardown receipt](history/2026-12-11-integration-trial-baseline-receipts.md) |
| 5 | CAPTCHA with Turnstile on sign-in, sign-up and code requests; Have I Been Pwned on every password-setting route added by this goal. | 4 | done [challenge & HIBP checks](history/2026-12-11-integration-trial-baseline-receipts.md) |
| 6 | Username, Two Factor, Multi Session and One-Time Token, with their screens. | 3, 12 for the operator's reset | done [API & 4-screen receipts](history/2026-12-11-integration-trial-accounts.md) |
| 7 | Email OTP's remaining flows: address verification, password reset and invitation delivery. | 4 | done [email-code receipts; invitation-delivery credit withdrawn](decisions/2026-12-16-the-invitation-delivery-credit-is-withdrawn.md) |
| 8 | Passkey, bound to each stage's exact host. | 4 | done [passkey browser & origin receipts](history/2026-12-11-integration-trial-passkey.md) |
| 9 | Google and Microsoft sign-in, then Google One Tap. | 4 | done [live sign-ins and Microsoft address change](history/2026-12-16-microsoft-address-continuity.md) |
| 10 | Phone Number. | Nothing | dropped [decision](../../decisions/2026-12-05-phone-number-is-out-of-the-better-auth-goal.md) |
| 11 | Teams, Team Permissions and Dynamic Access Control on the one membership authority. | 3 | done [team and role checks](history/2026-12-11-integration-trial-groups.md) |
| 12 | Admin: operators named in a stage setting, with marked impersonation of at most an hour. | 3 | done [operator & impersonation receipts](history/2026-12-12-integration-trial-operators.md) |
| 13 | SSO with OIDC and SAML, domain verification and provisioning, with the Prairie and Northline proof repeated. | 4, 9 | done [SSO, SAML & screen receipts](history/2026-12-12-integration-trial-sso.md) |
| 14 | The remaining SCIM lifecycle: reactivation, deletion, group changes and a second directory. | 4 | done [SCIM lifecycle receipt](history/2026-12-11-integration-trial-baseline-receipts.md) |
| 15 | OAuth Provider, JWT and the read-only MCP client, with consent revoked and the member removed. | 4 | done [MCP & device checks](history/2026-12-11-integration-trial-mcp-device.md) |
| 16 | Device Authorization (CIMD moved out by decision). | 15 | done [device check](history/2026-12-11-integration-trial-mcp-device.md) |
| 17 | API Key and Agent Auth. | 15 | done [API key & Agent Auth receipts](history/2026-12-11-integration-trial-keys-agent.md) |
| 18 | Stripe in test mode. | 4 | done [Checkout, signed webhook and duplicate event](history/2026-12-16-stripe-webhook.md) |
| 19 | Dub. | 4 | done [slow-test credit](history/2026-12-14-dub-slow-test-credit.md) |
| 20 | Move staging's authentication store to PostgreSQL through Alchemy as the cutover rehearsal, with stable identifiers read before and after. | 5–19 | done [staging receipt](history/2026-12-15-staging-postgres.md) |
| 21 | Reconcile every line of the capture against `main`, tear down or name what is kept, and close the goal in its own pull request. | 2–20 | done [capture reconciliation and resource readbacks](history/2026-12-16-capture-closeout.md) |

## Scope at closeout

Phone Number and CIMD moved out by decision. Step 7 excludes invitation delivery. The [reconciliation](history/2026-12-16-capture-closeout.md) distinguishes hosted checks from the accepted slow tests.
