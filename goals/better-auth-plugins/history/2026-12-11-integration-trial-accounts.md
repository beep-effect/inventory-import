---
type: History
title: "Account flows and operator recovery hosted check (step 6)"
description: "Hosted auth-integration.yml run 48786302150 API proof for step 6 (trial-accounts), the CrossSiteRequest handoff fix in PR #1728 after run 48779316461, headless Chromium screen observations for Username, Multi Session and One-Time Token, and why Two Factor screens stay doing."
---

# Account flows and operator recovery hosted check (step 6)

On 2026-12-11, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`0a16bf3db67ddcc6c8b5a7fec746941187cf20f2`) in run [`48786302150`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150), completing the live API proof for Step 6 (`Username`, `Two Factor`, `Multi Session`, and `One-Time Token`) via `bun run --silent beep app auth trial-accounts`. Combined with the headless Chromium journeys in CI run [`48784337045`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045/job/149980990499) (`Two reviewers on one draft`), Username, Multi Session, and One-Time Token now have both hosted API and screen evidence. Two Factor and Operator Recovery screens have not been seen on screen yet, so Step 6 remains `doing` in [PLAN.md](../PLAN.md).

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

## Screens observed vs. not seen on screen

Headless Chromium journeys in CI run [`48784337045`](https://github.com/beep-effect/inventory-import/actions/runs/48784337045/job/149980990499) (`Two reviewers on one draft`, job `149980990499`, `12:39:41Z`–`12:44:13Z`) exercised three of Step 6's four screen surfaces on the disposable site:

| Capability | Screens in `access-web` | Observed headless Chromium output (`149980990499`) | Status |
| --- | --- | --- | --- |
| Username | `UsernameDialog.component.tsx`, `SignIn.screen.tsx` | `journey username`: `The password hint survived a refused username and reload. Dana kept her replacement username and email sign-in. Marcus claimed the released name. A refused rename left him signed in as Marcus on his next sign-in, with only Example Works available.` | Seen on screen |
| Multi Session | `BrowserAccounts.component.tsx`, `SignOutDialog.component.tsx`, `ContinueAsAccount.component.tsx` | `journey browser-accounts`: `The shared browser switched from Elena to Dana and signed out. The stale tab asked to reload. Dana remained signed in on the independent browser.` | Seen on screen |
| One-Time Token | `BrowserHandoff.component.tsx`, `SignIn.screen.tsx` | `journey browser-handoff`: `The account menu issued a code. The second browser opened Marcus’s account. The third browser showed the refusal on reuse.` | Seen on screen |
| Two Factor & Operator Recovery | `Authenticator.component.tsx`, `RecoveryHistory.component.tsx`, `SignIn.screen.tsx` | Not walked in headless Chromium (`authenticator` is composed on PostgreSQL only via `PluginStores.Enum.Postgres`). | Not seen on screen (Step 6 stays `doing`) |

## Teardown readback

Job [`149996509951`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150/job/149996509951) ran `alchemy destroy --stage auth-integration --yes` and `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- `Absent: Worker inventory-website-auth-integration.`
- `Absent: Worker inventory-modelworker-auth-intlij4wwy225rjk4dr7tmn2bdw.`
- `Absent: D1 10c0a85f-206d-4c72-9fb3-9afe9b692918.`
- `Absent: Hyperdrive 77a4e05ffd31488398c6b62f78cde7d8.`
- `Absent: Neon branch br-square-cloud-avu5upc0.`
- `Absent: Neon branch br-bitter-haze-av7aea6l.`
- `Absent: Neon project calm-salad-78578804.`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
