---
type: History
title: "Hosted Google, Microsoft, and One Tap checks (step 9)"
description: "Hosted auth-integration.yml run 48962861847 proof for step 9 (trial-social: SignInFeatures exposure, narrow Google GIS static headers, headless Chromium Google/Microsoft authorize redirects, One Tap GIS readiness without CSP/COEP errors, social refusal banners, and deployed callback refusals), OppoldIPLaw Entra optionalClaims edit, production header release notice, and live sign-ins held for Benjamin."
---

# Hosted Google, Microsoft, and One Tap checks (step 9)

On 2026-12-12, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`0d204bb9d0462af64183d2237f2751e746b18ee3`) in run [`48962861847`](https://github.com/beep-effect/inventory-import/actions/runs/48962861847), completing the automated hosted checks for Step 9 (`Google sign-in`, `Microsoft sign-in`, and `Google One Tap`, [SPEC.md](../SPEC.md) lines 43–45) alongside the earlier live Google social hand sign-in receipt in [Google, Entra OIDC, and Entra SAML hand sign-ins](2026-12-09-google-and-entra-hand-sign-in.md). Under [`2026-12-12-step-9-holds-live-interactive-sign-ins.md`](../decisions/2026-12-12-step-9-holds-live-interactive-sign-ins.md), Step 9 stays `doing` until Benjamin completes the remaining live interactive Microsoft and Google One Tap browser sign-ins.

## Implementation landed before this run

- **Step 9 `trial-social` suite, Google GIS headers, and `oneTapClient` dismissal behavior (PR [#1752](https://github.com/beep-effect/inventory-import/pull/1752), `dd22c142ec70bbd5a53d102b8feda6cd516c05b3`, merged `2026-12-12T09:45:20Z`):**
  - Narrowed `apps/inventory/public/_headers` (`Content-Security-Policy` for `https://accounts.google.com/gsi/client`, `/gsi/style`, `/gsi/`, and `Cross-Origin-Opener-Policy: same-origin-allow-popups`) while keeping `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and API headers in `apps/inventory/src/server/Security.rules.ts` unchanged, pinned by `apps/inventory/test/server/Security.test.ts` and documented in `docs/standards/security.md` under [`2026-12-12-google-gis-header-exception.md`](../decisions/2026-12-12-google-gis-header-exception.md).
  - Configured `oneTapClient({ clientId, promptOptions: { maxAttempts: 0 } })` in `packages/drivers/better-auth/src/internal/browserClient.ts` so One Tap dismissal leaves the sign-in form active without suppressing reload prompts during a walk.
  - Added Microsoft changed-address persistence tests and Google One Tap / OAuth parity and refusal tests in `packages/access/host/test/SocialSignIn.slow.test.ts`.
  - Added `bun run --silent beep app auth trial-social` (`apps/inventory/cli/src/commands/Auth/AuthTrialSocial.command.ts`), regenerated `docs/commands.md`, and wired `trial-social` into `.github/workflows/auth-integration.yml`.
- **`trial-social` Turnstile challenge readiness fix (PR [#1753](https://github.com/beep-effect/inventory-import/pull/1753), `0d204bb9d0462af64183d2237f2751e746b18ee3`, merged `2026-12-12T10:21:51Z`):**
  - After initial `auth-integration.yml` run `48959665602` on `dd22c142ec70bbd5a53d102b8feda6cd516c05b3` passed `Screen [social-one-tap-gis]` and failed clicking `Sign in with Google` before `cf-turnstile-response` populated (`takeChallenge` in `packages/access/web/src/SignIn/Turnstile.browser.ts`), updated `verifySocialStart` in `apps/inventory/cli/src/commands/Auth/AuthTrialSocial.command.ts` to call `waitForChallenge(input.page)` before `submitAndWaitPost`.

## Non-production Entra app edit and production header notice

- **Non-production OppoldIPLaw Entra test app edit (`2026-12-12T08:56Z`):** Updated `optionalClaims.idToken` on the dedicated non-production test app registration `Inventory auth-integration sign-in` (`SignInAudience: AzureADandPersonalMicrosoftAccount`, object ID `adb38ad1-625a-4e13-9b06-ae228c3caeff` in the OppoldIPLaw tenant) via `az ad app update --id adb38ad1-625a-4e13-9b06-ae228c3caeff` to include `email`, `verified_primary_email`, and `verified_secondary_email`, verified via `az ad app show`. Better Auth's Microsoft Entra provider reads those ID-token claims when establishing `emailVerified` without weakening `accountLinking` (`packages/access/host/src/SocialSignIn.config.ts`). No other edits were made in the OppoldIPLaw tenant.
- **Production release notice:** Production carries the `apps/inventory/public/_headers` Google GIS CSP and `Cross-Origin-Opener-Policy: same-origin-allow-popups` header change on its next release, which is Benjamin's authorization (`SPEC.md` Non-goals; [`2026-12-12-google-gis-header-exception.md`](../decisions/2026-12-12-google-gis-header-exception.md) condition (d)).

## Hosted run `48962861847`

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `0d204bb9d0462af64183d2237f2751e746b18ee3` (`createdAt: 2026-12-12T10:23:20Z`, `updatedAt: 2026-12-12T10:47:34Z`)
- Job 1 ([`150595857568`](https://github.com/beep-effect/inventory-import/actions/runs/48962861847/job/150595857568)): `Verify trial provider accounts` — `success` (`10:23:25Z`–`10:23:53Z`)
- Job 2 ([`150596005911`](https://github.com/beep-effect/inventory-import/actions/runs/48962861847/job/150596005911)): `Apply the integration stage and run its plugin checks` — `success` (`10:23:56Z`–`10:44:44Z`)
- Job 3 ([`150601981057`](https://github.com/beep-effect/inventory-import/actions/runs/48962861847/job/150601981057)): `Remove the dedicated stage and verify its resource IDs` — `success` (`10:44:47Z`–`10:47:33Z`)

### Observed checks (`trial-social`, `10:27:01Z`–`10:27:19Z`)

- `Screen [social-one-tap-gis]: loaded https://accounts.google.com/gsi/client (HTTP 200) with window.google.accounts.id.prompt mounted and 0 CSP/COEP or page errors.`
- `Screen [social-google-start]: clicked "Sign in with Google", observed POST /api/auth/sign-in/social HTTP 200 and redirect to https://accounts.google.com/o/oauth2/v2/auth with configured client_id, https://inventory-website-auth-integration.elpresidank.workers.dev/api/auth/callback/google, state, and code_challenge.`
- `Screen [social-microsoft-start]: clicked "Sign in with Microsoft", observed POST /api/auth/sign-in/social HTTP 200 and redirect to https://login.microsoftonline.com/common/oauth2/v2.0/authorize with configured client_id, https://inventory-website-auth-integration.elpresidank.workers.dev/api/auth/callback/microsoft, state, and code_challenge.`
- `Screen [social-refusal-alert]: ?error=signup_disabled and ?error=account_not_linked both displayed "That provider did not sign you in. Sign in with your password, or use an account whose address is already verified here." while keeping the sign-in form active.`
- `Screen [social-form-after-one-tap]: sign-in form stayed active alongside Google One Tap, signed in as "Trial reviewer", and signed back out cleanly.`
- Deployed API & header checks: confirmed `GET /api/v1/identity/session` exposes configured `GOOGLE_CLIENT_ID` and `microsoft: true`, confirmed deployed `/` matches the narrowed static `Content-Security-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`, and `X-Frame-Options: DENY`, and verified invalid `/api/auth/callback/google`, `/api/auth/callback/microsoft` (`302` error redirect, no session cookie), and `/api/auth/one-tap/callback` (`400`, no session cookie) left stored Neon `user` count unchanged.
- `Verified SignInFeatures, Google/Microsoft OAuth redirects, One Tap GIS headers and non-blocking sign-in form, social refusal banners, and deployed callback refusals.`

### Prior live Google social receipt (`2026-12-09`)

A real Google OAuth callback into Prairie (`usr_google_member`, `providerId: google`, `2026-12-09T21:39:04Z`) was previously recorded in [Google, Entra OIDC, and Entra SAML hand sign-ins](2026-12-09-google-and-entra-hand-sign-in.md).

## Held interactive sign-ins for Benjamin

Under [`2026-12-12-step-9-holds-live-interactive-sign-ins.md`](../decisions/2026-12-12-step-9-holds-live-interactive-sign-ins.md), Step 9 stays `doing` until Benjamin runs the remaining live interactive callbacks against a deployed integration stage using his own Microsoft and Google sessions:

1. Live Microsoft social sign-in callback (`/api/auth/callback/microsoft`) with the updated `adb38ad1-625a-4e13-9b06-ae228c3caeff` `optionalClaims`, including verifying a changed Microsoft account address keeps the same person without creating a duplicate account (`SPEC.md` line 44).
2. Live unapproved-account refusal on `/api/auth/callback/google` with a Google account not seeded in Inventory (`SPEC.md` line 43).
3. Live signed-in Google One Tap prompt and `/api/auth/one-tap/callback` sign-in into `usr_google_member` (`SPEC.md` line 45).

## Teardown readback

Job [`150601981057`](https://github.com/beep-effect/inventory-import/actions/runs/48962861847/job/150601981057) downloaded artifact `trial-readback-48962861847-1` (ID `16611843471`, digest `sha256:9504ac00ad41764033da395e8870ab0376656418f6c164e6901fe4997b70a2a6`), destroyed `auth-integration`, and ran `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- Site Worker: `inventory-website-auth-integration` (`inventory-website-auth-integration.elpresidank.workers.dev`) — `Absent`
- Model Worker: `inventory-modelworker-auth-intk6a4vitbqngl3joo74a3hm3o` — `Absent`
- D1 database: `35f02ab7-1b44-4369-804c-4c5eaaab4fb1` — `Absent`
- Hyperdrive: `f169203d6ca4475dab5834315751951c` — `Absent`
- Neon project: `shy-paper-87899544` (parent branch `br-raspy-wave-amusbdjp`, child branch `br-polished-silence-amh3lsxa`) — `Absent`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
