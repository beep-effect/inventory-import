---
type: Goal
title: "better-auth-plugins"
description: "Every Better Auth plugin and integration Benjamin asked for, each working behind its normal entry point with hosted evidence, or moved out of scope by his decision."
status: done
from: explorations/better-auth
carriedFrom: goals/auth-provider-foundations
---

# Better Auth plugins and integrations

Benjamin asked for this goal by name on 2026-12-05, after [auth-provider-foundations](../auth-provider-foundations/SPEC.md) merged as `ad836c54` and he chose to [adopt the tested foundation](../../explorations/better-auth/decisions/2026-12-04-adopt-tested-auth-foundation.md). The [capture](../../explorations/better-auth/CAPTURE.md) is the scope, the [brief](../../explorations/better-auth/BRIEF.md) the direction and the [plugin coverage report](../../explorations/better-auth/research/03-plugin-coverage.md) the feature-by-feature analysis.

## Objective

Carry every capability of the capture from research to a working implementation on `main` with evidence from a hosted stage. A capability Benjamin moves out of the goal is closed by his recorded decision and by nothing else. A deferred capability stays open.

## Starting point on December 5

Compared on 2026-12-05 against `origin/main` at `5e10d0980`. No open pull request and no other goal owned any row below.

- The catalog pins `better-auth`, `@better-auth/core`, `@better-auth/drizzle-adapter` and `@better-auth/scim` at 1.7.29. No other plugin package is installed. The reference checkout's `v1.7.29` tag is the source baseline.
- [The Access options](../../packages/access/host/src/AuthOptions.config.ts) enable email and password, Organization with the three stored roles, Have I Been Pwned and email codes for verified accounts.
- Ordinary stages (`dev_`, `pr-`, `test_`, `staging`, `prod`) keep Better Auth on D1 without transactions. PostgreSQL through Hyperdrive exists on the dedicated trial stages only, and both were torn down after their receipts.
- SCIM provisioning, a role change and deactivation ran on the hosted access stage. Email-code delivery and redemption ran on the hosted inbox stage through Resend. [Access receipt](../auth-provider-foundations/history/2026-12-05-access-trial-receipt.md) · [Inbox receipt](../auth-provider-foundations/history/2026-12-05-inbox-trial-receipt.md)

The [December 5 capture audit](history/2026-12-05-capture-on-main.md) records the implementation and remaining proof for every requested capability on main at `742e49ecc`.

## Capabilities

Every row of the capture has one owner, one outcome a person or a caller can observe, and one acceptance check. The owner is the package that holds the rule; `access-host` composes each plugin, `access-web` holds its screens, `infra` its stage resources. "Hosted" means the dedicated integration stage, exercised through the browser, the API or the provider.

### Personal sign-in and protection

| Capability | Owner | Outcome | Acceptance check | State |
| --- | --- | --- | --- | --- |
| Email OTP | access-host, access-web | A verified account signs in with a code sent to its address | Hosted: delivery, redemption, reuse and expiry refused, unknown address makes no account | [Delivery, expiry, verification, address change and reset](history/2026-12-11-integration-trial-email-code.md) |
| Have I Been Pwned | access-host | A breached password is refused wherever a password is set | Test per password-setting route added here; the live prefix test still passes | [Breached passwords refused on change and reset](history/2026-12-11-integration-trial-baseline-receipts.md) |
| Two Factor | access-host, access-web | A person enrols an authenticator, is challenged at sign-in and recovers with a single-use code | Hosted browser: enrol, challenge, recovery code used twice is refused, trusted device revoked. A different named operator must approve an operator’s own recovery. An operator reset expires every session and trust grant for the recovered account. Another account on a shared browser stays signed in. The recovered member and named operators can read who performed the reset and when in account activity. The organization feed contains no reset entry. | [Account routes and browser journeys](history/2026-12-11-integration-trial-accounts.md) |
| Username | access-domain, access-host, access-web | A signed-in member [claims a sign-in username](../../decisions/2026-12-05-members-claim-their-own-sign-in-usernames.md) and [can change it in settings](../../decisions/2026-12-05-members-can-change-their-username.md). Its normalized value identifies the Alchemy claim aggregate. | Hosted browser: claim, sign in, rename and sign in again; a collision keeps the old name working; another member can claim the released name without gaining access to the first account. | [Account routes and browser journeys](history/2026-12-11-integration-trial-accounts.md) |
| Phone Number | access-host, access-web, infra | A person verifies a number and uses it as decided | Hosted: a provider test number receives a code; an expired code and a recycled number are refused | Moved out: [decision](../../decisions/2026-12-05-phone-number-is-out-of-the-better-auth-goal.md) |
| Passkey | access-host, access-web | A person adds a passkey and signs in with it | Hosted browser with a virtual authenticator: enrol, sign in, remove; a preview origin is refused | [Enrollment, origin refusal and removal](history/2026-12-11-integration-trial-passkey.md) |
| Google sign-in | access-host, access-web, infra | A person signs in with Google into their existing membership | Hosted: the real provider callback; an address with no approved account is refused | [Approved Google sign-in](history/2026-12-09-google-and-entra-hand-sign-in.md) and [unapproved account refusal](history/2026-12-15-integration-trial-social-hand-sign-in.md) |
| Microsoft sign-in | access-host, access-web, infra | A person signs in with Microsoft into their existing membership | Hosted: the real provider callback; a changed address keeps the same person | [Same member after a verified address change](history/2026-12-16-microsoft-address-continuity.md) |
| Google One Tap | access-host, access-web | The Google prompt signs a returning person in | Hosted browser: prompt and ordinary Google sign-in reach the same user; a dismissed prompt leaves the form | [Same Google user](history/2026-12-15-integration-trial-social-hand-sign-in.md) and [sign-in form availability](history/2026-12-12-integration-trial-social.md) |
| CAPTCHA | access-host, access-web, infra | Open sign-in and code routes require Turnstile. Trial sign-up stays closed | Hosted: missing, reused and valid challenges through the Worker | [Hosted test keys and slow tests for invalid and reused tokens](history/2026-12-11-integration-trial-baseline-receipts.md) |
| i18n | access-host, access-web | Better Auth's refusals read in the person's language | Test: a shipped locale and the fallback, with the code unchanged | Spanish refusal and English fallback passed in the hosted plugin suite. [Sign-in checks](history/2026-12-05-composition-reference-and-sign-in-checks.md) |
| Last Login Method | access-host, access-web | The sign-in page marks the method used last | Hosted browser: the mark follows a sign-in and survives a failed one | [Hint after refusal and reload](history/2026-12-11-integration-trial-baseline-receipts.md) |
| Multi Session | access-host, access-web | A person holds two accounts in one browser, switches accounts, and can sign out of all accounts on that browser | Hosted browser: switch across two organizations, refuse a stale tab, revoke a single session, then sign both accounts out while a separate browser keeps its session | [Account routes and browser journeys](history/2026-12-11-integration-trial-accounts.md) |

### Enterprise access

| Capability | Owner | Outcome | Acceptance check | State |
| --- | --- | --- | --- | --- |
| Organization | access-host | The model owns members and Better Auth refuses invitation writes | The role matrix through the plugin's routes and the Effect handlers | [Role checks](history/2026-12-11-integration-trial-groups.md) and [invitation delivery withdrawn](decisions/2026-12-16-the-invitation-delivery-credit-is-withdrawn.md) |
| Teams | access-domain, access-host, access-web | An admin groups members into teams | Hosted: create, add, remove; a member of another organization is refused | [Team and role checks](history/2026-12-11-integration-trial-groups.md) |
| Team Permissions | access-domain, access-host | Team create, update and delete follow the organization role | Test per role, and hosted for one refusal | [Team and role checks](history/2026-12-11-integration-trial-groups.md) |
| Dynamic Access Control | access-domain, access-host, access-web | An admin defines a role beyond the three | Hosted: grant, use, revoke; the same person in another organization is unaffected | [Team and role checks](history/2026-12-11-integration-trial-groups.md) |
| Admin | access-host, access-web | A named operator administers accounts across organizations | Hosted: an organization admin is refused; an impersonation is recorded | [Operator and impersonation checks](history/2026-12-12-integration-trial-operators.md) |
| SSO with OIDC | access-host, access-web, infra | A member signs in through their organization's identity provider | Hosted: a real provider callback into the right organization | [Registration, sign-in and assertion checks](history/2026-12-12-integration-trial-sso.md) |
| SSO with SAML | access-host, infra | The same through a SAML assertion | Hosted: service-provider flow, a replayed assertion refused | [Registration, sign-in and assertion checks](history/2026-12-12-integration-trial-sso.md) |
| Domain verification | access-host, access-web | A connection is used only once its domain is proved | Hosted: a pending domain is refused. A slow test verifies TXT admission | [Hosted refusal and simulated TXT admission](history/2026-12-12-integration-trial-sso.md) |
| User and organization provisioning | access-domain, access-host | A first SSO sign-in lands on an existing or approved membership | Hosted: an unlisted subject makes no member; a linked one opens its organization | [Provisioning and removal checks](history/2026-12-12-integration-trial-sso.md) |
| SCIM | access-domain, access-host | A directory creates, changes, deactivates, reactivates and deletes its people and groups | Hosted: each lifecycle request, a second directory refused | [Full directory lifecycle and isolation](history/2026-12-11-integration-trial-baseline-receipts.md) |

### External callers

| Capability | Owner | Outcome | Acceptance check | State |
| --- | --- | --- | --- | --- |
| OAuth Provider | access-host, access-web | A registered client obtains a scoped grant after the member consents | Hosted: authorization code with PKCE; a denied consent yields no token | [Consent, tokens and membership removal](history/2026-12-11-integration-trial-mcp-device.md) |
| JWT | access-host | Inventory signs tokens for approved OAuth and MCP resources only | Hosted: the key set verifies a token; the session token route answers 404 | [Consent, tokens and membership removal](history/2026-12-11-integration-trial-mcp-device.md) |
| MCP | catalog, access-host | A registered read-only client lists one consenting member's organization's items | Hosted: list; revoking consent and removing the member each end access | [Consent, tokens and membership removal](history/2026-12-11-integration-trial-mcp-device.md) |
| Device Authorization | access-host, access-web | A command line obtains a scoped grant from an approved code | Hosted approval, denial and second use. A slow test verifies expiry | [Hosted approval, denial and reuse with slow-test expiry](history/2026-12-11-integration-trial-mcp-device.md) |
| CIMD | access-host, infra | A client is admitted from its metadata document | Hosted: a valid document; a private address and a redirect are refused | Moved out: [decision](../../decisions/2026-12-14-move-cimd-out-of-better-auth-plugins.md) |
| API Key | access-host, access-web | An organization or a member issues a key bound to named actions | Hosted: a read, a rotated key refused, another organization refused | [Hosted API checks](history/2026-12-11-integration-trial-keys-agent.md) |
| Agent Auth | access-host, access-web | An approved agent acts within named capabilities | Hosted: grant, execute, expire, revoke | [Hosted API checks](history/2026-12-11-integration-trial-keys-agent.md) |
| One-Time Token | access-host, access-web | A signed-in member starts a handoff to another browser on the same Inventory site | Hosted browsers: redeem once as the same account; refuse reuse, expiry and a revoked session. Two racing redemptions yield one session handoff | [Account routes and browser journeys](history/2026-12-11-integration-trial-accounts.md) |

### Developer and commercial integrations

| Capability | Owner | Outcome | Acceptance check | State |
| --- | --- | --- | --- | --- |
| Better Auth OpenAPI | app server | The bundled Scalar page offers "Inventory API" and "Authentication" | Browser: each source selected and one harmless request sent to its own base; production keeps the page closed | [Both Scalar sources and production gate](history/2026-12-11-integration-trial-baseline-receipts.md) |
| Test Utils | access-host test construction | Tests build users and sessions through the plugin | The build refuses the plugin in a Worker bundle | The test construction and production build check passed in CI. [Build and marker evidence](history/2026-12-05-composition-reference-and-sign-in-checks.md) |
| Stripe | usage, access-host, infra | An organization subscribes in Stripe's test mode | Hosted: checkout, a signed webhook, the duplicate ignored, another organization refused | [Hosted Checkout, signed delivery, duplicate event and removal](history/2026-12-16-stripe-webhook.md) |
| Dub | access-host, infra | The agreed event reaches Dub with the agreed fields | Slow test of the agreed lead payload | Closed on slow-test credit; live Dub conversion API requires Business plan. [Decision](decisions/2026-12-14-credit-dub-slow-test-for-step-19.md), [receipt](history/2026-12-14-dub-slow-test-credit.md) |

## Non-goals

A production cutover of the authentication store, new spend, a DNS record of a live domain and real customer data or memberships each need their own authorization. The trial approvals of 2026-12-04 covered those trials only.

## Constraints

- **Settled and carried.** Verified accounts sign in by email code and unverified accounts keep their passwords and sessions. PostgreSQL holds Better Auth and directory state beside Inventory's membership and product records in D1. Stable identifiers, invitations, drafts and attribution are preserved, and membership has one authority. Removing someone from Prairie denies their next read, write and live update while their Northline session continues. Browser and model Worker sessions stay on their current path. Inventory signs tokens for approved OAuth and MCP resources only.
- **Provider prerequisites first, in Alchemy and Distilled.** Benjamin, 2026-12-05: "To the degree we can everything should be configured with alchemy & distilled." Each slice declares its stage resources, bindings and provider registrations as Alchemy resources and reads provider state back through Distilled. A provider package the vendored pin lacks (Stripe, Resend, Microsoft Graph) is vendored at the same pin before a console or a hand-written call is used, and a step neither supports is named in the slice's receipt. The pins are checked against the three reference checkouts before a plugin is composed.
- **Each feature through its own entry point**, with the failure that matters for it: a cross-tenant denial, a revoked grant, an expired code or a duplicate webhook.
- **Controlled identities and provider test modes.** Evidence is sanitized and kept in `history/`, with cost where it can be measured and the teardown readback.
- **Hosted CI is the check** while the workstation's compute limit holds. A screen nobody saw is written as "not seen on screen".
- Each pull request of this goal names `goals/better-auth-plugins`.

## Moved out by Benjamin

- **Phone Number.** [Out of this goal](../../decisions/2026-12-05-phone-number-is-out-of-the-better-auth-goal.md); it comes back with an SMS provider and a budget.
- **CIMD.** [Moved out of this goal](../../decisions/2026-12-14-move-cimd-out-of-better-auth-plugins.md).

## Final scope

The [December 16 reconciliation](history/2026-12-16-capture-closeout.md) records the evidence for each feature, the accepted test substitutions and the resources kept for repeat checks.

## Acceptance

- [x] The plugin packages are pinned beside `better-auth` and one composition serves both stores: `bun run beep app auth schema --check` and its PostgreSQL equivalent pass in hosted CI.
- [x] Every row of "Personal sign-in and protection" has its acceptance check recorded in `history/` from the hosted stage, or Benjamin's decision moving it out.
- [x] Every row of "Enterprise access" has the same, including the Prairie and Northline removal proof repeated with SSO and the full SCIM lifecycle.
- [x] The registered read-only MCP client lists one consenting member's organization's items on the hosted stage, and revoking consent and removing the member each end its access.
- [x] Every other row of "External callers" has its acceptance check recorded, or Benjamin's decision moving it out.
- [x] The Scalar page serves both documents, and the build refuses Test Utils in a Worker bundle.
- [x] [Stripe's hosted trial](history/2026-12-16-stripe-webhook.md) passed. [Benjamin's decision](decisions/2026-12-14-credit-dub-slow-test-for-step-19.md) accepts the Dub slow test in place of a live event.
- [x] `history/` holds a reconciliation of every line of the capture against `main`: a working implementation with its evidence, or his decision.
- [x] Every hosted resource made for this goal is torn down or named as kept, with the provider readback.

## Decisions

- [Adopt the tested authentication foundation](../../explorations/better-auth/decisions/2026-12-04-adopt-tested-auth-foundation.md).
- [Sign tokens for OAuth and MCP only](../../explorations/better-auth/decisions/2026-12-03-jwt-consumer-boundary.md); [a read-only MCP client is first](../../decisions/2026-12-03-read-only-mcp-first.md).
- [Email codes serve verified accounts only](../../decisions/2026-12-04-email-codes-serve-verified-accounts-only.md), for [an existing approved account](../../decisions/2026-12-03-first-email-otp-existing-account.md).
- [Keep the other organization's session](../../explorations/better-auth/decisions/2026-12-04-preserve-other-organization-sessions.md); [the directory connection acts](../../explorations/better-auth/decisions/2026-12-03-directory-connection-acts.md).
- [Resend delivered the hosted inbox](../../explorations/better-auth/decisions/2026-12-04-resend-for-hosted-inbox.md).
- [PostgreSQL serves the integration stage, then staging](../../explorations/better-auth/decisions/2026-12-05-postgresql-serves-integration-then-staging.md).
- [Google and Microsoft open a verified account only](../../decisions/2026-12-05-google-and-microsoft-open-a-verified-account-only.md).
- [A different named operator approves an operator’s authenticator reset](../../decisions/2026-12-05-a-different-operator-approves-operator-recovery.md).
- [Only the member and named operators see authenticator recovery activity](../../decisions/2026-12-05-recovery-activity-is-private-to-the-account.md).
- [Operator recovery signs the recovered member out everywhere](../../decisions/2026-12-05-operator-recovery-ends-the-members-sessions.md).
- [Passwordless members confirm authenticator enrollment with a fresh email sign-in code](../../decisions/2026-12-05-passwordless-members-confirm-enrollment-by-email.md).
- [Signing out clears authenticator trust on this browser](../../decisions/2026-12-05-signing-out-clears-authenticator-trust-on-this-browser.md).
- [A lost second factor is recovery codes, then an operator](../../decisions/2026-12-05-a-lost-second-factor-is-recovery-codes-then-an-operator.md).
- [A team is a group, and a defined role sits under the three](../../decisions/2026-12-05-a-team-is-a-group-and-a-defined-role-sits-under-the-three.md).
- [Operators are a named list and may sign in as a person](../../decisions/2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md).
- [A machine credential is the organization's or a person's](../../decisions/2026-12-05-a-machine-credential-is-the-organizations-or-a-persons.md).
- [The organization subscribes and no feature is gated](../../decisions/2026-12-05-the-organization-subscribes-and-no-feature-is-gated.md).
- [Dub receives its click id and the user id only](../../decisions/2026-12-05-dub-receives-its-click-id-and-the-user-id-only.md).
- [A passkey is bound to its stage's exact host](../../explorations/better-auth/decisions/2026-12-05-a-passkey-is-bound-to-its-stages-exact-host.md).
- [The integration stage runs for this goal and is torn down between proofs](../../explorations/better-auth/decisions/2026-12-05-the-integration-stage-runs-for-this-goal-and-is-torn-down-between-proofs.md).
- [Inventory gets its own Google and Entra test clients](../../explorations/better-auth/decisions/2026-12-05-inventory-gets-its-own-google-and-entra-test-clients.md); [the SSO proof uses the existing Entra tenant](../../explorations/better-auth/decisions/2026-12-05-the-sso-proof-uses-the-existing-entra-tenant.md).
- [Stripe's proof uses Benjamin's account in test mode](../../explorations/better-auth/decisions/2026-12-05-stripes-proof-uses-benjamins-account-in-test-mode.md).
- [Staging PostgreSQL keeps the D1 member roster and reopens non-creating routes](decisions/2026-12-14-staging-postgres-keeps-d1-member-roster-and-reopens-non-creating-routes.md).
- [Credit DubLead.slow.test.ts and close Step 19 without a live Dub API run](decisions/2026-12-14-credit-dub-slow-test-for-step-19.md).
- [Stripe test-mode proof waits for a test secret key or login in beep-dev-secrets](decisions/2026-12-14-stripe-proof-waits-for-test-key-in-beep-dev-secrets.md).
