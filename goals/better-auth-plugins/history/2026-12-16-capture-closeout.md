---
type: History
title: "Better Auth capture reconciliation"
description: "Step 21 maps the original request to the shipped entry points, trial results, scope decisions and provider cleanup."
---

# Better Auth capture reconciliation

I compared the [December 3 capture](../../../explorations/better-auth/CAPTURE.md) with `main` at
`903f1a69d8`, including the [Step 9 evidence](2026-12-16-microsoft-address-continuity.md) in
[#2037](https://github.com/beep-effect/inventory-import/pull/2037). The receipts below identify
the revisions actually exercised. This audit did not redeploy the stage.

## From research to the two stores

The [brief](../../../explorations/better-auth/BRIEF.md) splits the request into independently
testable changes. The [provider research](../../../explorations/better-auth/research/02-provider-foundations.md)
and [plugin analysis](../../../explorations/better-auth/research/03-plugin-coverage.md) cover the
Alchemy, Distilled and Better Auth references. The [decisions](../SPEC.md#decisions) record the
choices about identity, organization boundaries, token consumers and provider data.

The [catalog](../../../package.json) pins Better Auth and ten companion packages at 1.7.30.
Agent Auth has its own version, 0.6.2. [Access options](../../../packages/access/host/src/AuthOptions.config.ts)
and the [shared declarations](../../../packages/access/host/src/AuthPlugins.config.ts) select plugins
by store and available bindings. [CI checked both schemas](2026-12-11-integration-trial-baseline-receipts.md).
The [hosted workflow](../../../.github/workflows/fleet-auth-integration.yml) runs the
[trial commands](../../../apps/inventory/cli/src/commands/Auth) against the deployed entry points.

## What each entry point proved

| Capture item | Result and evidence |
| --- | --- |
| Two Factor | [Authenticator and operator recovery](2026-12-11-integration-trial-accounts.md) covered challenge, single-use recovery, trust revocation, separate operator approval, private history and the other account on a shared browser. |
| Username | [Claim and rename](2026-12-11-integration-trial-accounts.md) covered normalized sign-in, collision refusal and another member claiming the released name without inheriting access. |
| Phone Number | [Removed from scope](../../../decisions/2026-12-05-phone-number-is-out-of-the-better-auth-goal.md) pending an SMS provider and budget. |
| Email OTP | [Inbox delivery](../../auth-provider-foundations/history/2026-12-05-inbox-trial-receipt.md) and [email-code routes](2026-12-11-integration-trial-email-code.md) covered verification, address change, reset, reuse, expiry and refusal of unknown accounts. Invitation credit was withdrawn below. |
| Passkey | [Chromium with a virtual authenticator](2026-12-11-integration-trial-passkey.md) enrolled, signed in and removed a passkey. The preview origin failed. |
| SSO, OIDC and SAML | [Real Entra callbacks](2026-12-09-google-and-entra-hand-sign-in.md) opened Prairie. The [work-account journey](2026-12-12-integration-trial-sso.md) also exercised replay refusal with a synthetic SAML issuer. |
| Domain verification | The [hosted stage](2026-12-12-integration-trial-sso.md) refused a pending domain. [Accepted slow-test coverage](../decisions/2026-12-12-credit-slow-test-for-txt-admission.md) used simulated TXT resolution for 502, 204 and 409. Live DNS admission remains unproven. Only the [trial CLI](../../../apps/inventory/cli/src/commands/Auth/AuthTrial.command.ts) marks the verified trial branch directly. |
| SSO users and organizations | [Provisioning](2026-12-12-integration-trial-sso.md) refused an unlisted subject. Removing Prairie ended HTTP, RPC, live updates and SAML re-entry there while Northline stayed usable. |
| SCIM | [Directory requests](2026-12-11-integration-trial-baseline-receipts.md) covered creation, role and group changes, deactivation, reactivation, deletion and refusal of a second directory. |
| CAPTCHA and Have I Been Pwned | [Turnstile test keys](../decisions/2026-12-09-integration-stage-test-keys-and-routes.md) exercised missing and accepted challenges. [Slow tests](2026-12-11-integration-trial-baseline-receipts.md) covered invalid and reused tokens. Trial sign-up was closed. Password change and reset refused breached passwords. |
| i18n and Last Login Method | [Spanish and English fallback](2026-12-11-integration-trial-baseline-receipts.md) preserved the error code. The browser kept the last successful method after refusal and reload. |
| Multi Session and One-Time Token | [Account checks](2026-12-11-integration-trial-accounts.md) covered switching, stale tabs, single and browser-wide revocation, and independent browsers. Only one racing handoff succeeded. Expired, reused, revoked and cross-origin attempts failed. |
| Open API and Test Utils | [Scalar](2026-12-11-integration-trial-baseline-receipts.md) sent requests to both document bases. The [build checks](2026-12-05-composition-reference-and-sign-in-checks.md) kept the reference closed in production and test helpers out of the Worker. |
| JWT, OAuth Provider and MCP | [Consent and PKCE](2026-12-11-integration-trial-mcp-device.md) covered denial, key matching against JWKS and a read-only item list. Tampering returned 401. Consent revocation and Prairie removal each returned 403. Northline still returned 200. The session token route returned 404 under the [issuer decision](../../../explorations/better-auth/decisions/2026-12-03-jwt-consumer-boundary.md). |
| Google and One Tap | [Both callbacks](2026-12-15-integration-trial-social-hand-sign-in.md) reached the same approved user. An unapproved account failed. The [ordinary form](2026-12-12-integration-trial-social.md) stayed usable. |
| Microsoft | [Three callbacks](2026-12-16-microsoft-address-continuity.md) kept one provider link, one user and one Prairie viewer membership across a verified email change. |
| Admin | [Operator checks](2026-12-12-integration-trial-operators.md) refused an organization admin and recorded the named operator during time-limited impersonation. |
| Agent Auth and API Key | [Hosted API calls](2026-12-11-integration-trial-keys-agent.md) exercised scoped execution, expiry and revocation, personal and organization keys, rotation and cross-organization refusal. Screens were not observed. |
| Organization, Teams, Team Permissions and Dynamic Access Control | [Team and role checks](2026-12-11-integration-trial-groups.md) covered creation, rename, removal, foreign-member refusal and organization-scoped grants and revocation. The model now owns membership writes. [Benjamin withdrew invitation delivery](../decisions/2026-12-16-the-invitation-delivery-credit-is-withdrawn.md). The [current trial](../../../apps/inventory/cli/src/commands/Auth/AuthTrialEmailCode.command.ts) expects 404 and no mail. |
| Device Authorization | [Hosted checks](2026-12-11-integration-trial-mcp-device.md) covered approval, denial, reuse and revocation. [Expiry uses slow-test credit](../decisions/2026-12-11-credit-slow-test-for-device-code-expiry.md). |
| CIMD | [Moved out by decision](../../../decisions/2026-12-14-move-cimd-out-of-better-auth-plugins.md). The MCP proof used a registered client. |
| Stripe | [Test Checkout](2026-12-16-stripe-webhook.md) charged zero without a card. Cross-organization requests and an unsigned event failed. Signed delivery produced one subscription and a resend left one row. |
| Dub | [The slow test](2026-12-14-dub-slow-test-credit.md) checks only click ID and user ID after admission. [Benjamin accepted that evidence](../decisions/2026-12-14-credit-dub-slow-test-for-step-19.md). The free plan blocked live conversion. No upgrade, link or lead followed. |

## What remains with providers

- **Repeat checks.** Keep the [main-only Actions environment](2026-12-05-hosted-trial-provider-check.md)
  and its protected bindings. [Alchemy](../../../packages/infra/src/AuthTrialWorkflow.stack.ts)
  manages the environment. Distilled verified the preview Cloudflare account and free Neon organization.
  The [Resend sender](2026-12-09-integration-stage-resend-sender.md) stays restricted to the verified
  domain with a test mailbox. [Email delivery](2026-12-11-integration-trial-email-code.md) exercised it.
- **Identity providers.** Keep the [test clients](../../../explorations/better-auth/decisions/2026-12-05-inventory-gets-its-own-google-and-entra-test-clients.md)
  used by the Google and Microsoft callbacks and [Entra SSO](2026-12-09-google-and-entra-hand-sign-in.md).
  The [dedicated unlicensed member](2026-12-16-microsoft-address-continuity.md) remains disabled with
  its original mail restored, sessions revoked and Temporary Access Pass removed.
- **Disposable stages.** The linked run receipts record removal by provider ID. The
  [stuck Worker and temporary Access configuration](2026-12-15-integration-trial-social-hand-sign-in.md)
  were cleared. The [last address trial](2026-12-16-microsoft-address-continuity.md) confirmed both
  Workers, D1, Hyperdrive, both Neon branches and the project absent. The temporary preview token
  was revoked. The test keys required no Turnstile widget.
- **Stripe test mode.** [Cleanup](2026-12-16-stripe-webhook.md) confirmed the subscription canceled,
  customer deleted, endpoint absent and price and product archived. The existing test account and
  protected configuration remain. The proof used Stripe's retry endpoint directly because the
  pinned Distilled client lacked that operation.
- **Staging.** Keep PostgreSQL and the uncached Hyperdrive binding for both Workers.
  [All 59 rows across 23 tables matched before sign-in](../../better-auth-api/history/2026-12-15-staging-postgres.md).
  D1 retains the member roster. [Both staging accounts signed in](2026-12-15-staging-postgres.md)
  and the public password failed. The rollback procedure preserves the populated store.
  Production did not move.
