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
| 2 | Schema-free plugins on the composition both stores share: Last Login Method, i18n, Better Auth OpenAPI in the bundled Scalar page, and Test Utils confined to the test construction with a build refusal. | 1 | doing |
| 3 | Pin the first-party plugin packages at 1.7.29 and check each against the reference tag. Make one plugin composition that the D1 and PostgreSQL constructions both read, with a PostgreSQL schema check beside the SQLite one. | 1 | doing |
| 4 | The hosted proof stage: bring the dedicated integration stage back through Alchemy with PostgreSQL, Resend and a Turnstile widget, a harness that records a receipt, and a teardown readback. | 3 | doing |
| 5 | CAPTCHA with Turnstile on sign-in, sign-up and code requests; Have I Been Pwned on every password-setting route added by this goal. | 4 | doing |
| 6 | Username, Two Factor, Multi Session and One-Time Token, with their screens. | 3, 12 for the operator's reset | doing |
| 7 | Email OTP's remaining flows: address verification, password reset and invitation delivery. | 4 | doing |
| 8 | Passkey, bound to each stage's exact host. | 4 | doing |
| 9 | Google and Microsoft sign-in, then Google One Tap. | 4 | doing [hosted proof waits](history/2026-12-08-social-sign-in-status.md) |
| 10 | Phone Number. | Nothing | dropped [decision](../../decisions/2026-12-05-phone-number-is-out-of-the-better-auth-goal.md) |
| 11 | Teams, Team Permissions and Dynamic Access Control on the one membership authority. | 3 | doing |
| 12 | Admin: operators named in a stage setting, with marked impersonation of at most an hour. | 3 | doing |
| 13 | SSO with OIDC and SAML, domain verification and provisioning, with the Prairie and Northline proof repeated. | 4, 9 | doing |
| 14 | The remaining SCIM lifecycle: reactivation, deletion, group changes and a second directory. | 4 | doing |
| 15 | OAuth Provider, JWT and the read-only MCP client, with consent revoked and the member removed. | 4 | doing |
| 16 | Device Authorization and CIMD. | 15 | todo |
| 17 | API Key and Agent Auth. | 15 | doing |
| 18 | Stripe in test mode. | 4 | todo |
| 19 | Dub. | 4 | todo |
| 20 | Move staging's authentication store to PostgreSQL through Alchemy as the cutover rehearsal, with stable identifiers read before and after. | 5–19 | todo |
| 21 | Reconcile every line of the capture against `main`, tear down or name what is kept, and close the goal in its own pull request. | 2–20 | todo |

## Current blocker

None. Every decision the steps named was answered on 2026-12-05 and is linked from the SPEC.

## Follow-ups

- Contain the DOM library that SSO brings into the Worker. `@better-auth/sso`'s typings import samlify, whose XML dependencies (`@xmldom/xmldom`, `xpath`) declare `lib="dom"`. Once the plugin composition imports the SSO plugin, the app's Worker and test compiles type-check DOM globals that will not exist in the Worker at run time. Step 13's pull request (#1423) only typed `AUTH_EMAIL` and a test's request options so that both compile again. Either stub samlify's types or keep the SSO plugin's typings out of the Worker compile, then add a check that the Worker compile has no DOM library.
