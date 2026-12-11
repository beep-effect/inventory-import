---
type: History
title: "Account flows and operator recovery hosted check (step 6)"
description: "Hosted auth-integration.yml runs 48786302150 and 48811467196 API and headless Chromium screen proofs for step 6 (trial-accounts and trial-accounts --screens), closing Username, Two Factor, Multi Session, and One-Time Token."
---

# Account flows and operator recovery hosted check (step 6)

On 2026-12-11, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`0a16bf3db67ddcc6c8b5a7fec746941187cf20f2`) in run [`48786302150`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150), completing the live API proof for Step 6 (`Username`, `Two Factor`, `Multi Session`, and `One-Time Token`) via `bun run --silent beep app auth trial-accounts`. Later on 2026-12-11, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`d07db4f1aa7de6712b54b24b9296dcc9e8ea84eb`) in run [`48811467196`](https://github.com/beep-effect/inventory-import/actions/runs/48811467196), walking the Two Factor and Operator Recovery screens in headless Chromium via `bun run --silent beep app auth trial-accounts --screens`. Combined with the headless Chromium journeys in CI run [`48784337045`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045/job/149980990499) (`Two reviewers on one draft`), all four Step 6 capabilities now have hosted API and seen-on-screen evidence, so Step 6 is `done` in [PLAN.md](../PLAN.md).

## Prior implementation and cross-origin handoff fix

PR [#1727](https://github.com/beep-effect/inventory-import/pull/1727) (`1aec5d482ff5cfa333dacec58a034e17f00b90e1`) added `apps/inventory/cli/src/commands/Auth/AuthTrialAccounts.command.ts` (`trial-accounts`), `apps/inventory/cli/test/TrialAccounts.test.ts`, and the Stage Step 25 wiring in `.github/workflows/auth-integration.yml`.

In live run [`48779316461`](https://github.com/beep-effect/inventory-import/actions/runs/48779316461) on `1aec5d482ff5cfa333dacec58a034e17f00b90e1`, Job 1 and Steps 12–24 passed, and Step 25 failed at the cross-origin browser handoff redemption check with `Cross-origin browser handoff redemption returned an unexpected body.` (`packages/access/host/src/SignIn.route.ts` enforces `SignIn.guard` before Better Auth handlers, returning HTTP 403 `{"_tag":"CrossSiteRequest"}` from `packages/kernel/src/AccessError.errors.ts` rather than Better Auth's `HANDOFF_ORIGIN` error).

PR [#1728](https://github.com/beep-effect/inventory-import/pull/1728) (`0a16bf3db67ddcc6c8b5a7fec746941187cf20f2`) updated `verifyBrowserHandoff` in `AuthTrialAccounts.command.ts` and `TrialAccounts.test.ts` to decode `CrossSiteRequest` with HTTP 403 and require `Cookies.isEmpty(crossOrigin.cookies)`, while keeping all same-origin One-Time Token proofs (`SPEC.md` line 77, [SPEC](../SPEC.md)) intact.

## Hosted run `48786302150`

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `0a16bf3db67ddcc6c8b5a7fec746941187cf20f2`
- Job 1 ([`149987462278`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150/job/149987462278)): `Verify trial provider accounts` — `success` (`12:51:29Z`–`12:52:00Z`)
- Job 2 ([`149987767777`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150/job/149987767777)): `Apply the integration stage and run its plugin checks` — `success` (`12:52:03Z`–`13:07:40Z`)
- Job 3 ([`149996509951`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150/job/149996509951)): `Remove the dedicated stage and verify its resource IDs` — `success` (`13:07:44Z`–`13:10:13Z`)

### Observed API checks (`trial-accounts`)

**`bun run --silent beep app auth trial-accounts`** (`12:57:34Z`–`13:00:56Z`)

- `Verified browser handoff single redemption, racing refusal, reuse refusal, cross-origin refusal, sender sign-out independence and revoked-session refusal.`
- `Verified username claim, case-insensitive sign-in, collision refusal, rename and released-name isolation.`
- `Verified multi-session switching across organizations, stale-tab refusal, single-session removal and browser-wide sign-out preserving independent browsers.`
- `Verified two-factor enrollment, TOTP challenge, backup-code single use, trust revocation, second-operator self-recovery approval, shared-browser preservation and private recovery activity.`
- `Verified expired browser handoff code is refused while issuing session stays valid.`

## Screens observed

Headless Chromium journeys in CI run [`48784337045`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045/job/149980990499) (`Two reviewers on one draft`, job `149980990499`, `12:39:41Z`–`12:44:13Z`) exercised three of Step 6's four screen surfaces on the disposable site, and `trial-accounts --screens` in run [`48811467196`](https://github.com/beep-effect/inventory-import/actions/runs/48811467196/job/150076019685) exercised Two Factor and Operator Recovery on the deployed integration stage:

| Capability | Screens in `access-web` | Observed headless Chromium output | Status |
| --- | --- | --- | --- |
| Username | `UsernameDialog.component.tsx`, `SignIn.screen.tsx` | Run [`48784337045`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045/job/149980990499) (`journey username`): `The password hint survived a refused username and reload. Dana kept her replacement username and email sign-in. Marcus claimed the released name. A refused rename left him signed in as Marcus on his next sign-in, with only Example Works available.` | Seen on screen |
| Multi Session | `BrowserAccounts.component.tsx`, `SignOutDialog.component.tsx`, `ContinueAsAccount.component.tsx` | Run [`48784337045`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045/job/149980990499) (`journey browser-accounts`): `The shared browser switched from Elena to Dana and signed out. The stale tab asked to reload. Dana remained signed in on the independent browser.` | Seen on screen |
| One-Time Token | `BrowserHandoff.component.tsx`, `SignIn.screen.tsx` | Run [`48784337045`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045/job/149980990499) (`journey browser-handoff`): `The account menu issued a code. The second browser opened Marcus’s account. The third browser showed the refusal on reuse.` | Seen on screen |
| Two Factor & Operator Recovery | `Authenticator.component.tsx`, `RecoveryHistory.component.tsx`, `SignIn.screen.tsx`, `SignedIn.component.tsx` | `trial-accounts --screens` on run [`48811467196`](https://github.com/beep-effect/inventory-import/actions/runs/48811467196/job/150076019685): signed in, enrolled TOTP, challenged at `/?verify=authenticator` with recovery-code reuse refusal and browser trust, ran operator recovery from `NoOrganization`, and verified member forced sign-out, second-factor bypass and 2 private recovery activity entries. | Seen on screen |

## Hosted screen run `48811467196`

PR [#1730](https://github.com/beep-effect/inventory-import/pull/1730) (`0e625178c6769d6d8307a49ef1fa0f20d250d821`) added `NoOrganizationAuthenticator` in `apps/inventory/src/web/Shell/SignedIn.component.tsx` so organization-less named operators can open `AuthenticatorDialog`, added `apps/inventory/cli/src/commands/Auth/TrialAuthenticatorScreen.task.ts`, and wired `trial-accounts --screens` into `.github/workflows/auth-integration.yml`.

In run [`48804626308`](https://github.com/beep-effect/inventory-import/actions/runs/48804626308) on `0e625178c6769d6d8307a49ef1fa0f20d250d821`, Job 1 (`150051537342`) and Job 3 (`150057870725`) succeeded, while Job 2 (`150051930137`) passed all API checks through Two Factor and failed waiting for the Turnstile response token because `apps/inventory/public/_headers` sets `script-src 'self'` without `'unsafe-eval'`, blocking Playwright's string `page.waitForFunction`.

PR [#1731](https://github.com/beep-effect/inventory-import/pull/1731) (`d07db4f1aa7de6712b54b24b9296dcc9e8ea84eb`) switched `waitForChallenge` in `TrialAuthenticatorScreen.task.ts` to poll `page.frameLocator("iframe[data-sign-in-verification]").locator('input[name="cf-turnstile-response"]').inputValue(...)` in Playwright's utility world.

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `d07db4f1aa7de6712b54b24b9296dcc9e8ea84eb`
- Job 1 ([`150075656763`](https://github.com/beep-effect/inventory-import/actions/runs/48811467196/job/150075656763)): `Verify trial provider accounts` — `success` (`15:15:36Z`–`15:16:05Z`)
- Job 2 ([`150076019685`](https://github.com/beep-effect/inventory-import/actions/runs/48811467196/job/150076019685)): `Apply the integration stage and run its plugin checks` — `success` (`15:16:08Z`–`15:33:25Z`)
- Job 3 ([`150087754176`](https://github.com/beep-effect/inventory-import/actions/runs/48811467196/job/150087754176)): `Remove the dedicated stage and verify its resource IDs` — `success` (`15:33:29Z`–`15:35:39Z`)

### Observed Two Factor and Operator Recovery screen stages (`trial-accounts --screens`)

**`bun run --silent beep app auth trial-accounts --screens`** (`15:22:06Z`–`15:26:52Z`)

- `Screen [sign-in]: typed northline-member@inventory-trial.invalid and password; read "Northline member. Theme and sign out".`
- `Screen [authenticator-enroll]: opened "Authenticator app", typed current password, read setup key (52 chars) and 10 recovery codes, typed 6-digit TOTP, read "Your authenticator is now enabled."`
- `Screen [authenticator-challenge]: redirected to /?verify=authenticator ("Confirm your sign-in"), redeemed 1 recovery code, refused reused recovery code ("Inventory could not confirm that entry. Try again."), checked "Trust this browser", signed in with TOTP, and read "Your authenticator is enabled. If you lose it, sign in with a recovery code."`
- `Screen [operator-recovery]: signed in as operator@inventory-trial.invalid ("Create your organization"), opened "Authenticator app", reviewed "northline-member@inventory-trial.invalid", checked verification box, clicked "Reset authenticator for Northline member", read "Northline member’s authenticator was reset." and 2 "Trial operator reset the authenticator." entries.`
- `Screen [member-recovered]: reloading member browser returned to sign-in; signing in again bypassed second factor; opening "Authenticator app" showed "Current password" enrollment form and 2 "Trial operator reset the authenticator." entries with timestamp "Dec 11, 2026, 3:26 PM" (2026-12-11T15:26:39.282Z).`

## Teardown readback

### Run `48786302150`

Job [`149996509951`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150/job/149996509951) ran `alchemy destroy --stage auth-integration --yes` and `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- `Absent: Worker inventory-website-auth-integration.`
- `Absent: Worker inventory-modelworker-auth-intlij4wwy225rjk4dr7tmn2bdw.`
- `Absent: D1 10c0a85f-206d-4c72-9fb3-9afe9b692918.`
- `Absent: Hyperdrive 77a4e05ffd31488398c6b62f78cde7d8.`
- `Absent: Neon branch br-square-cloud-avu5upc0.`
- `Absent: Neon branch br-bitter-haze-av7aea6l.`
- `Absent: Neon project calm-salad-78578804.`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`

### Run `48811467196`

Job [`150087754176`](https://github.com/beep-effect/inventory-import/actions/runs/48811467196/job/150087754176) ran `alchemy destroy --stage auth-integration --yes` and `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- `Absent: Worker inventory-website-auth-integration.`
- `Absent: Worker inventory-modelworker-auth-intkmqre6ldpibxmrrpujgmv5wk.`
- `Absent: D1 c8cf5191-41cc-4fed-a53c-3a34ccb6ca2d.`
- `Absent: Hyperdrive 85d0964b82214d5ab5c7f9aee24ecbcb.`
- `Absent: Neon branch br-dark-dust-am2mljsk.`
- `Absent: Neon branch br-weathered-hill-ammt8pjf.`
- `Absent: Neon project icy-forest-47868137.`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
