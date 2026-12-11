---
type: History
title: "Passkey hosted browser and preview-origin hosted checks (step 8)"
description: "Hosted auth-integration.yml run 48888446991 proof for step 8 (trial-passkey: Chromium virtual authenticator enrollment, passkey sign-in, UI removal, and preview-origin/clientDataJSON/rpId refusals) after PRs #1738 and #1739, plus verified teardown."
---

# Passkey hosted browser and preview-origin hosted checks (step 8)

On 2026-12-11, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`b1b22be655b7cbdd5ae62d6b23715e1b24828e91`) in run [`48888446991`](https://github.com/beep-effect/inventory-import/actions/runs/48888446991), completing the hosted proof for Step 8 (`Passkey`, bound to each stage's exact host).

## Implementation landed before this run

- **Step 8 hosted browser & preview-origin checks (PR [#1738](https://github.com/beep-effect/inventory-import/pull/1738), `8adbe8d91d884d87e88620a454c737370136abcf`, and PR [#1739](https://github.com/beep-effect/inventory-import/pull/1739), `b1b22be655b7cbdd5ae62d6b23715e1b24828e91`):**
  - Extracted shared hosted Chromium auth screen helpers (`signInOnScreen`, `signOutAccountMenu`, `openMenuDialog`, `closeDialog`) into `apps/inventory/cli/src/commands/Auth/TrialBrowser.task.ts`.
  - Upgraded `bun run --silent beep app auth trial-passkey` (`apps/inventory/cli/src/commands/Auth/AuthTrialPasskey.command.ts`) to drive Chromium with a virtual CTAP2 authenticator (`hasResidentKey: true`, `hasUserVerification: true`): enrol `Integration passkey` through the `Passkeys` dialog, sign out and sign back in via `Sign in with a passkey` as `Trial reviewer` (`usr_reviewer`), verify preview-origin refusals on authentication, remove `Integration passkey` through the `Passkeys` dialog (so `generate-register-options` returns an empty `excludeCredentials` list), and verify preview-origin refusals on `verify-registration` (`403 CrossSiteRequest`, `400 FAILED_TO_VERIFY_REGISTRATION`, 0 passkeys stored) and browser `preview` `rpId` (`SecurityError`), with unit tests in `apps/inventory/cli/test/TrialPasskey.test.ts`.
  - Added host slow-test coverage in `packages/access/host/test/Passkey.slow.test.ts` asserting `403 INVALID_ORIGIN` on preview `Origin` headers, `400 FAILED_TO_VERIFY_REGISTRATION` on preview `clientDataJSON.origin`, 0 passkeys stored, and only the 1 original session preserved.

## Hosted run `48888446991`

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `b1b22be655b7cbdd5ae62d6b23715e1b24828e91`
- Job 1 ([`150348394851`](https://github.com/beep-effect/inventory-import/actions/runs/48888446991/job/150348394851)): `Verify trial provider accounts` — `success` (`22:23:10Z`–`22:23:40Z`)
- Job 2 ([`150348708098`](https://github.com/beep-effect/inventory-import/actions/runs/48888446991/job/150348708098)): `Apply the integration stage and run its plugin checks` — `success` (`22:23:43Z`–`22:43:07Z`)
- Job 3 ([`150359106040`](https://github.com/beep-effect/inventory-import/actions/runs/48888446991/job/150359106040)): `Remove the dedicated stage and verify its resource IDs` — `success` (`22:43:11Z`–`22:45:30Z`)

### Observed checks (step 8)

- **`bun run --silent beep app auth trial-passkey`** (`22:29:15Z`–`22:29:31Z`)
  - `Screen [passkey-enroll]: opened "Passkeys", read "No passkeys registered.", typed "Integration passkey", clicked "Add passkey", and read "Integration passkey" with "Remove Integration passkey".`
  - `Screen [passkey-sign-in]: signed out to the sign-in screen, clicked "Sign in with a passkey", and reached the signed-in shell as "Trial reviewer" (usr_reviewer).`
  - `Screen [passkey-remove]: opened "Passkeys", clicked "Remove Integration passkey", read "No passkeys registered.", and confirmed 0 passkeys remain via API.`
  - `Refused preview origin (https://inventory-website-pr-999.elpresidank.workers.dev) on passkey authentication (403 CrossSiteRequest, 400 AUTHENTICATION_FAILED), registration (403 CrossSiteRequest, 400 FAILED_TO_VERIFY_REGISTRATION, count stayed 0), and browser preview rpId (SecurityError).`

Step 8 (`Passkey`) now has hosted browser virtual-authenticator and preview-origin refusal receipts for every check required by [SPEC.md](../SPEC.md) line 42 and moves to `done`.

## Teardown readback

Job [`150359106040`](https://github.com/beep-effect/inventory-import/actions/runs/48888446991/job/150359106040) downloaded artifact `trial-readback-48888446991-1` (ID `16575078083`, digest `sha256:c8b967129cb3d3d80a4add4dc869fe4380b0247ffd06b8a50d1b5ab1db0ca183`), destroyed `auth-integration`, and ran `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- Site Worker: `inventory-website-auth-integration` (`inventory-website-auth-integration.elpresidank.workers.dev`) — `Absent`
- Model Worker: `inventory-modelworker-auth-int52tymcnmrxg3boex3qgbhwcg` — `Absent`
- D1 database: `df27da1e-a28a-45ef-82fd-c7b322f261ba` — `Absent`
- Hyperdrive: `c4115fbd33804ceebcae0c2d6c90feed` — `Absent`
- Neon project: `aged-bar-03489190` (parent branch `br-super-term-awnlbah6`, child branch `br-autumn-smoke-awqavwlx`) — `Absent`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
