---
type: History
title: "Hosted SSO, SAML, WorkAccountSignIn, provisioning, and removal checks (step 13)"
description: "Hosted auth-integration.yml run 48950241474 proof for step 13 (trial --sso and trial-sso: Entra OIDC/SAML registration, pending-domain and verify-domain refusals, headless Chromium WorkAccountSignIn screens, signed SAML replay and provisioning refusals, and Prairie/Northline removal), completing step 13 alongside prior Entra hand sign-ins and recorded gaps."
---

# Hosted SSO, SAML, `WorkAccountSignIn`, provisioning, and removal checks (step 13)

On 2026-12-12, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`293cbbc5e96fd51287e323599df049477a9c5f71`) in run [`48950241474`](https://github.com/beep-effect/inventory-import/actions/runs/48950241474), completing the automated hosted checks for Step 13 (`SSO with OIDC`, `SSO with SAML`, `Domain verification`, and `User and organization provisioning`, [SPEC.md](../SPEC.md) lines 60–63) alongside the earlier live Microsoft Entra OIDC and Entra SAML hand sign-in receipts in [Google, Entra OIDC, and Entra SAML hand sign-ins](2026-12-09-google-and-entra-hand-sign-in.md).

## Implementation landed before this run

- **Hosted `trial-sso` workflow, synthetic SAML IdP, and browser walkthrough (PR [#1748](https://github.com/beep-effect/inventory-import/pull/1748), `270c675ead564c6d0e9bd18e21cb36914a9a6f8a`):**
  - Added `bun run --silent beep app auth trial-sso` (`apps/inventory/cli/src/commands/Auth/AuthTrialSso.command.ts`) with an ephemeral per-run RSA SAML IdP (`apps/inventory/cli/src/commands/Auth/TrialSamlIdp.task.ts`, `apps/inventory/cli/test/TrialSamlIdp.test.ts`), stage-only Neon domain verification (`markSsoVerifiedOnBranch` in `apps/inventory/cli/src/commands/Auth/TrialStageDb.task.ts`), and headless Chromium `WorkAccountSignIn` browser steps (`apps/inventory/cli/src/commands/Auth/TrialBrowser.task.ts`).
  - Wired `trial-sso` into `.github/workflows/auth-integration.yml` and recorded delegated decisions [`2026-12-12-credit-slow-test-for-txt-admission.md`](../decisions/2026-12-12-credit-slow-test-for-txt-admission.md) and [`2026-12-12-step-13-walks-work-account-sign-in.md`](../decisions/2026-12-12-step-13-walks-work-account-sign-in.md).
- **`WorkAccountSignIn` refusal alert filter (PR [#1749](https://github.com/beep-effect/inventory-import/pull/1749), `32c1041cbe5fbffb2ec90c2fedd027975d711c32`):**
  - Filtered Playwright's `page.getByRole("alert")` lookup in `apps/inventory/cli/src/commands/Auth/AuthTrialSso.command.ts` by the expected refusal copy so `@ui-sdk/react`'s visually-hidden `data-ui-sdk-announcer` live region no longer triggers a strict-mode collision.
- **People list `memberId` decode fix (PR [#1750](https://github.com/beep-effect/inventory-import/pull/1750), `293cbbc5e96fd51287e323599df049477a9c5f71`):**
  - Updated `PrairiePeople` in `apps/inventory/cli/src/commands/Auth/AuthTrialSso.command.ts` to decode `memberId` from `GET /api/v1/people` (`Person` schema in `packages/access/contract/src/People/values/Person.value.ts`).

## Hosted run `48950241474`

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `293cbbc5e96fd51287e323599df049477a9c5f71`
- Job 1 ([`150555465608`](https://github.com/beep-effect/inventory-import/actions/runs/48950241474/job/150555465608)): `Verify trial provider accounts` — `success` (`08:04:06Z`–`08:04:37Z`)
- Job 2 ([`150555625209`](https://github.com/beep-effect/inventory-import/actions/runs/48950241474/job/150555625209)): `Apply the integration stage and run its plugin checks` — `success` (`08:04:40Z`–`08:29:45Z`)
- Job 3 ([`150562868893`](https://github.com/beep-effect/inventory-import/actions/runs/48950241474/job/150562868893)): `Remove the dedicated stage and verify its resource IDs` — `success` (`08:29:49Z`–`08:31:58Z`)

### Observed checks (step 13)

- **`bun run --silent beep app auth trial --sso`** (`08:06:46Z`–`08:06:56Z`; see [Prairie's Entra SSO providers on the integration stage](2026-12-09-entra-sso-registration.md)):
  - `Registered entra-oidc for Prairie (HTTP 200).`
  - `Registered entra-saml for Prairie (HTTP 200).`
  - `Marked the domain verified for 2 provider(s) on the integration stage.`
  - `The stage serves entra-saml's service-provider metadata with its entity id and ACS (HTTP 200).`
  - `The entra-oidc sign-in sends the browser to login.microsoftonline.com.`
  - `The entra-saml sign-in sends the browser to login.microsoftonline.com.`
- **`bun run --silent beep app auth trial-sso`** (`08:06:56Z`–`08:08:55Z`):
  - **Admin admission & pending-domain / DNS refusals:** Refused non-admin viewer registration on `POST /api/auth/sso/register` (`403`), registered a pending `.invalid` SAML provider starting with `domainVerified: false` and a TXT `domainVerificationToken`, refused unverified SSO starts (`401` by `providerId` and `email` on `POST /api/auth/sign-in/sso`, `401` on `POST /api/auth/sso/saml2/sp/acs/<providerId>`), and observed `502 DOMAIN_VERIFICATION_FAILED` from live `POST /api/auth/sso/verify-domain` before stage-only domain verification and `409 DOMAIN_VERIFIED` afterward.
  - **`WorkAccountSignIn` browser walkthrough (headless Chromium):**
    - `Screen [work-account-pending]: opened "Sign in with your work account (SSO)", typed sso-member@prairie-sso.invalid in "Work email", clicked "Continue with single sign-on", observed POST /api/auth/sign-in/sso HTTP 401 and alert "Work account sign-in did not start for that email. Check the address, or ask your admin whether single sign-on is set up for it."`
    - `Screen [work-account-redirect]: after stage domain verification, submitted sso-member@prairie-sso.invalid in "Work email", observed POST /api/auth/sign-in/sso HTTP 200 and browser redirect to https://idp.prairie-sso.invalid/sso with SAMLRequest and RelayState.`
  - **SAML sign-in, replay refusals, and provisioning refusals:** Established a Prairie `mem_sso_prairie` session via signed SAML ACS (`302`, session cookie verified on `GET /api/v1/identity/session`), refused exact SAML response replay without minting a session, refused replaying `Assertion/@ID` on a fresh `InResponseTo` (`error=replay_detected`), refused an unlisted SAML subject (0 Neon user rows created, Prairie `/api/v1/people` count unchanged), and refused a Northline-only member signing into Prairie SAML (Prairie membership count unchanged).
  - **Prairie & Northline removal check:** Established an active `mem_sso_northline` session via Northline SAML, opened an `ImportStatus.watch` WebSocket subscription and HTTP draft as `mem_sso_prairie`, removed `mem_sso_prairie` via `DELETE /api/v1/people/mem_sso_prairie` (`204`), verified HTTP `/api/v1/imports/:id` & `/api/v1/imports/uploads` `401`, model RPC `MySteps` `NotSignedIn`, fresh WebSocket reconnect `NotSignedIn`, clean close of the open watch after draft deletion with 0 post-removal frames, refused SAML re-login, and confirmed `mem_sso_northline` retained Northline session, `/api/v1/imports/open`, upload, read, and delete (`204`), then deleted synthetic providers through `delete-provider`.
  - `Verified SSO registration refusal, pending-domain and TXT refusals, WorkAccountSignIn walkthrough, SAML replay and provisioning refusals, and Prairie/Northline removal across HTTP, model RPC, and WebSocket.`

### Live OIDC and SAML hand sign-in receipts (2026-12-09)

Real browser OIDC callback and Microsoft Entra SAML POST-binding sign-ins into Prairie were previously proved by hand on stage revision `3a53bc6fce` for `usr_entra_member` (`entra-oidc` at `2026-12-09T21:39:53Z` and `entra-saml` at `2026-12-09T21:41:16Z`) and recorded in [Google, Entra OIDC, and Entra SAML hand sign-ins](2026-12-09-google-and-entra-hand-sign-in.md).

## Held gaps and open questions

- **Live DNS TXT-record admission held for Benjamin (beside CIMD, Stripe, and Dub):** Under [`2026-12-12-credit-slow-test-for-txt-admission.md`](../decisions/2026-12-12-credit-slow-test-for-txt-admission.md), live DNS TXT record creation is a hard stop in `SPEC.md` Non-goals, so hosted TXT-record admission (`204`) is **not** proven live and remains held for Benjamin beside CIMD (Step 16), Stripe (Step 18), and Dub (Step 19). `packages/access/host/test/Sso.slow.test.ts` is credited for mocked TXT resolution moving `POST /api/auth/sso/verify-domain` from `502` to `204` and `409` alongside hosted pending-domain and `verify-domain` refusals in `trial-sso`. `markVerified` (`markSsoVerifiedOnBranch`) is strictly a stage-only trial CLI write against the integration stage's Neon branch and is never exposed as an HTTP route in the application Worker.
- **Admin SSO settings panel in `access-web`:** Under [`2026-12-12-step-13-walks-work-account-sign-in.md`](../decisions/2026-12-12-step-13-walks-work-account-sign-in.md), Step 13 walked the existing `WorkAccountSignIn` screen; whether to add an admin SSO provider and domain-verification settings panel in `packages/access/web` is an open product question for Benjamin.
- **Worker DOM library containment follow-up:** Filed separately as issue [#1747](https://github.com/beep-effect/inventory-import/issues/1747) (see [SSO brings the DOM library into the Worker compile](2026-12-09-sso-dom-library.md)).

Step 13 moves to `done` with these receipts and recorded gaps.

## Teardown readback

Job [`150562868893`](https://github.com/beep-effect/inventory-import/actions/runs/48950241474/job/150562868893) downloaded artifact `trial-readback-48950241474-1` (ID `16606313406`, digest `sha256:50856f12997e5ed7df2f4cdcf25a7145c0103430749046f556af7882b229181a`), destroyed `auth-integration`, and ran `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- Site Worker: `inventory-website-auth-integration` (`inventory-website-auth-integration.elpresidank.workers.dev`) — `Absent`
- Model Worker: `inventory-modelworker-auth-intdryam6lktvoarxswfe5vo4ip` — `Absent`
- D1 database: `fe6f6721-aeb5-4d75-a19a-32f01d5fdb7a` — `Absent`
- Hyperdrive: `d80da82ea0344befb1d2a122e14221f3` — `Absent`
- Neon project: `spring-brook-01445421` (parent branch `br-hidden-sunset-awncgiry`, child branch `br-rapid-dream-awg645sa`) — `Absent`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
