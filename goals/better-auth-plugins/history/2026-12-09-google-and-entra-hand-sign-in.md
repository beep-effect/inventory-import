---
type: History
title: "Google, Entra OIDC, and Entra SAML hand sign-ins on the integration stage"
description: "Steps 9 and 13: hosted sign-in proofs on the integration stage with Google, Entra OIDC, and Entra SAML, the two plugin integration fixes discovered during sign-in, and the verified teardown."
---

# Google, Entra OIDC, and Entra SAML hand sign-ins

On 2026-12-09 (21:39–21:42 UTC), the dedicated `auth-integration` stage was deployed from local stage work (`local-20261209`, attempt 1, revision `3a53bc6fce`) and exercised in Chrome using existing Google and Microsoft sessions (no passwords typed) for the seeded hand-signed accounts under [the Google decision](../decisions/2026-12-09-the-google-proof-signs-in-as-benjamin.md) and [the Entra decision](../decisions/2026-12-09-the-entra-proof-signs-in-as-benjamin.md).

## Observed sign-ins

The stage's PostgreSQL `account` table recorded all three provider links for the two seeded Prairie members:

- **Google (`google`):** `usr_google_member` (seeded from `AUTH_INTEGRATION_GOOGLE_MEMBER`) signed in through Google's real OAuth flow and reached Prairie as a viewer; account created `2026-12-09T21:39:04Z`.
- **Entra OIDC (`entra-oidc`):** `usr_entra_member` (seeded from `AUTH_INTEGRATION_ENTRA_MEMBER`) signed in through Entra OIDC, accepted user-only consent (organization-wide consent left unchecked), and reached Prairie as a viewer; account created `2026-12-09T21:39:53Z`.
- **Entra SAML (`entra-saml`):** after the SAML assertion route fix and stage redeploy, `usr_entra_member` completed the service-provider SAML sign-in and reached Prairie; account created `2026-12-09T21:41:16Z`.

## Bugs found and fixed (`cf76e10e42`)

1. **OIDC discovery origin restriction:** `@better-auth/sso` only fetches an OIDC discovery document when the discovery origin is in `trustedOrigins`, and the stage trusts its own origin only. `oidcRegistration` in `apps/inventory/cli/src/commands/Auth/TrialSso.task.ts` now passes Entra's published v2.0 endpoints (`authorize`, `token`, `discovery/v2.0/keys`, `https://graph.microsoft.com/oidc/userinfo`) with `skipDiscovery: true`.
2. **SAML ACS cross-site rejection:** `SignIn.route.ts` rejected `POST /api/auth/sso/saml2/sp/acs/entra-saml` with `CrossSiteRequest`, because the SAML POST binding posts assertions directly from Microsoft's origin. `SignInRoute` now exempts only `POST /api/auth/sso/saml2/sp/acs/<providerId>`, where Better Auth's SSO plugin verifies the assertion signature and relay state.
3. **Hand-signed member address updates:** `trial --prepare` in `AuthTrial.command.ts` updates the hand-signed member email on conflict (`ON CONFLICT(id) DO UPDATE SET email=excluded.email`) when its secret variable changes.

## Teardown readback

After recording the sign-in evidence, the integration stage was destroyed (`alchemy destroy`) and verified absent via `bun run beep app auth trial-removed` (with `GITHUB_REPOSITORY=beep-effect/inventory-import`, `GITHUB_RUN_ID=local-20261209`, `GITHUB_RUN_ATTEMPT=1`, `GITHUB_SHA=3a53bc6fce9a8353bbb38e4dcce787fe7ba70fd7`): 13 resources removed and Neon project deletion confirmed on Cloudflare account `29979135c6a99c5286187fac6a73f005` / Neon organization `org-floral-mode-51795665`:

- Site Worker: `inventory-website-auth-integration` (`inventory-website-auth-integration.elpresidank.workers.dev`)
- Model Worker: `inventory-modelworker-auth-intxtx72sytqju47tnhc5upxqab`
- D1 database: `63fb4f62-f458-4f19-b3f0-be35aa0b43f8`
- Hyperdrive: `f2e366c9da684cd7be1dd76ed57d0277`
- Neon project: `restless-block-93236281` (parent branch `br-raspy-sky-aqls5r98`, child branch `br-winter-tree-aqrvfxg1`)

## Related notes

- [Google and Microsoft sign-in status](2026-12-08-social-sign-in-status.md)
- [Prairie's Entra SSO providers on the integration stage](2026-12-09-entra-sso-registration.md)
- [The sign-in screen, one way at a time](2026-12-09-sign-in-screen.md)
- [SSO DOM library follow-up](2026-12-09-sso-dom-library.md)
