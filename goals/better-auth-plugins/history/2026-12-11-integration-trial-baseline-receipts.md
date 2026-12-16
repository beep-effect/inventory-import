---
type: History
title: "Hosted stage and Chromium receipts for steps 2, 3, 4, 5 and 14"
description: "Verbatim hosted proof outputs from auth-integration.yml run 48786302150 and CI run 48784337045 closing Plan Steps 2, 3, 4, 5 and 14."
---

# Hosted stage and Chromium receipts for steps 2, 3, 4, 5 and 14

On 2026-12-11, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`0a16bf3db67ddcc6c8b5a7fec746941187cf20f2`) in run [`48786302150`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150), alongside full green hosted CI run [`48784337045`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045) (`Two reviewers on one draft`, job [`149980990499`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045/job/149980990499)). Together with [earlier plugin and schema checks](2026-12-05-composition-reference-and-sign-in-checks.md), [plugin check wiring](2026-12-09-integration-stage-plugin-checks.md), and [SCIM workflow checks](2026-12-09-integration-workflow-checks.md), these outputs close Steps 2, 3, 4, 5 and 14 in [PLAN.md](../PLAN.md).

## Runs referenced

- **Live integration workflow:** `auth-integration.yml` (`proof=plugin-checks`) on `0a16bf3db67ddcc6c8b5a7fec746941187cf20f2`, run [`48786302150`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150):
  - Job 1 ([`149987462278`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150/job/149987462278)): `Verify trial provider accounts` — `success` (`12:51:29Z`–`12:52:00Z`)
  - Job 2 ([`149987767777`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150/job/149987767777)): `Apply the integration stage and run its plugin checks` — `success` (`12:52:03Z`–`13:07:40Z`)
  - Job 3 ([`149996509951`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150/job/149996509951)): `Remove the dedicated stage and verify its resource IDs` — `success` (`13:07:44Z`–`13:10:13Z`)
- **Hosted CI (merge queue on `0a16bf3db67ddcc6c8b5a7fec746941187cf20f2`):** run [`48784337045`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045) — `success`, including `Two reviewers on one draft` (job [`149980990499`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045/job/149980990499), `12:39:41Z`–`12:44:13Z`).

## Step 2 — Last Login Method, i18n, Better Auth OpenAPI, Test Utils

- **Hosted integration (`bun run --silent beep app auth trial-reference`, job `149987767777`, `12:54:08Z`–`12:54:13Z`):**
  - `inventory.last_login_method reads email after the sign-in and still after a failed one.`
  - `Served both documents (Inventory API, Authentication) and answered one request on each base (HTTP 200).`
  - `The refusal reads "Correo electrónico o contraseña no válidos" in Spanish and falls back to English; its code is kept.`
- **Headless Chromium screens (`Two reviewers on one draft`, job `149980990499`):**
  - `journey api-reference`: `Authentication returned Dana's session. Inventory API returned database health. Both requests were sent from the reference page.` (Scalar viewer selected both sources and sent a read to each base).
  - `journey username`: verified the visible `"You last signed in with a password on this browser."` hint (`packages/access/web/src/SignIn/LastLoginHint.component.tsx`) appears after sign-in and persists across a failed sign-in and page reload (`The password hint survived a refused username and reload.`).
- **Production Scalar gate & Test Utils Worker refusal:** established in [composition and sign-in checks](2026-12-05-composition-reference-and-sign-in-checks.md) and re-verified across hosted CI run `48784337045`.

## Step 3 — Shared plugin composition, version pins and schema checks

- Root `package.json` pins `better-auth` and all ten installed `@better-auth/*` packages (`@better-auth/api-key`, `@better-auth/core`, `@better-auth/drizzle-adapter`, `@better-auth/i18n`, `@better-auth/mcp`, `@better-auth/oauth-provider`, `@better-auth/passkey`, `@better-auth/scim`, `@better-auth/sso`, `@better-auth/stripe`) together at `1.7.30`.
- `packages/access/host/src/AuthPlugins.config.ts` declares the shared plugin composition read by both the D1 and PostgreSQL constructions (`SignIn.route.ts` and `TrialSignIn.route.ts`).
- Both SQLite (`bun run beep app auth schema --check`) and PostgreSQL schema checks (`TrialSchema.config.ts` and `PostgresSchema.task.ts`) pass in hosted CI ([composition and sign-in checks](2026-12-05-composition-reference-and-sign-in-checks.md) and CI run `48784337045`).

## Step 4 — Hosted proof stage and verified teardown

- Per [the integration stage decision](../decisions/2026-12-09-integration-stage-test-keys-and-routes.md), Job 1 (`149987462278`) verified provider ownership (`Verified the preview Cloudflare account and the free Neon organization.`), and Job 2 (`149987767777`) deployed the isolated `auth-integration` stage through Alchemy with Cloudflare Workers, D1, Hyperdrive, Neon PostgreSQL, Resend, and Cloudflare's always-pass Turnstile test keys, uploading the `trial-readback-48786302150-1` artifact before running Steps 12–26.
- Job 3 (`149996509951`) destroyed the stage with `alchemy destroy --stage auth-integration --yes` and confirmed all 7 resource identifiers via `bun run --silent beep app auth trial-removed`:
  - `Absent: Worker inventory-website-auth-integration.`
  - `Absent: Worker inventory-modelworker-auth-intlij4wwy225rjk4dr7tmn2bdw.`
  - `Absent: D1 10c0a85f-206d-4c72-9fb3-9afe9b692918.`
  - `Absent: Hyperdrive 77a4e05ffd31488398c6b62f78cde7d8.`
  - `Absent: Neon branch br-square-cloud-avu5upc0.`
  - `Absent: Neon branch br-bitter-haze-av7aea6l.`
  - `Absent: Neon project calm-salad-78578804.`
  - `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`

## Step 5 — CAPTCHA (Turnstile) and Have I Been Pwned

- **Hosted integration (`bun run --silent beep app auth trial-challenge`, job `149987767777`, `12:53:36Z`–`12:53:42Z`):**
  - `sign-in/email refused the missing challenge (HTTP 400 MISSING_RESPONSE).`
  - `sign-in/username refused the missing challenge (HTTP 400 MISSING_RESPONSE).`
  - `email-otp/send-verification-otp refused the missing challenge (HTTP 400 MISSING_RESPONSE).`
  - `sign-in/email-otp refused the missing challenge (HTTP 400 MISSING_RESPONSE).`
  - `sign-in/email passed the challenge and refused the unknown account (HTTP 401).`
  - `sign-up/email is closed on this trial (HTTP 404).`
  - `request-password-reset is closed on this trial (HTTP 404).`
  - `change-password refused a breached password (HTTP 400 PASSWORD_COMPROMISED); it is unchanged.`
- **Hosted password reset via email code (`bun run --silent beep app auth trial-email-code`, job `149987767777`, `13:01:18Z`):**
  - `The reset by code refused a breached password (HTTP 400 PASSWORD_COMPROMISED).`
- Invalid and reused Turnstile tokens are refused by `packages/access/host/test/TrialTurnstile.slow.test.ts`, and production/staging stages reject Turnstile test keys and integration switches in `packages/access/host/test/IntegrationStage.test.ts` (CI run `48784337045`).

## Step 14 — SCIM remaining lifecycle

- **Hosted integration (`bun run --silent beep app auth trial-directory`, job `149987767777`, `12:53:50Z`–`12:54:08Z`):**
  - `A credential of no configured directory was refused (HTTP 401).`
  - `Created the linked directory person (HTTP 201).`
  - `Created the viewers group (HTTP 201); D1 holds Dana as a Prairie viewer.`
  - `Renamed the group (HTTP 200).`
  - `The group member remove was accepted (HTTP 200).`
  - `The group member add was accepted (HTTP 200).`
  - `Deleted the group (HTTP 204).`
  - `Deactivated the person (HTTP 200); D1 removed Prairie and kept Northline.`
  - `Reactivated the person (HTTP 200); the directory reads them as active.`
  - `Deleted the person (HTTP 204, then 404); D1 holds Prairie removed and Northline kept.`
