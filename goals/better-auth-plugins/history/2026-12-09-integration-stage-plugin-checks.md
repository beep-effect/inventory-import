---
type: History
title: "The integration stage's plugin checks"
description: "Why run 48313081741 refused its own outputs, the pinned Worker name, the test keys and plugin routes on the integration stage only, and which acceptance rows of steps 2, 5, 7, 8, 12, 15 and 17 the workflow now checks."
---

# The integration stage's plugin checks

On 2026-12-09 the integration stage was changed under the decisions to
[serve Turnstile's test keys and the plugin routes](../decisions/2026-12-09-integration-stage-test-keys-and-routes.md)
and to [pin the Worker's name](../decisions/2026-12-09-pin-the-integration-worker-name.md). The workflow runs only
from `main`, so none of the checks below has run against a deployed stage yet.

## Why run 48313081741 refused its outputs

`trial-outputs --file first.json` stopped with "The Alchemy outputs do not identify the expected workers.dev trial."
The decoder accepted the stage's output. The file did not start with it: Alchemy's console logger writes its records
with `console.log`, so `alchemy state read … > first.json` put
`[13:32:47.120] INFO: Cloudflare: using environment variables (…)` above the JSON. The command now reads the JSON
document below any number of Alchemy log records and refuses any other text above it. The workflow also reads the
state with `ALCHEMY_LOG_LEVEL=error`. The test (`apps/inventory/cli/test/TrialOutputs.test.ts`) holds that log
record and the run's real identifiers, all of them public resource IDs.

## The stage

- The website Worker is named `inventory-website-auth-integration` exactly, at
  `https://inventory-website-auth-integration.elpresidank.workers.dev`: no zone, no DNS record. `alchemy destroy`
  removes it as before, and `trial-removed` still requires its absence.
- The stage creates no Turnstile widget. It binds Cloudflare's always-pass pair (site key
  `1x00000000000000000000AA`) and `AUTH_TRIAL_PLUGIN_ROUTES=on`. The trial handler then serves both OpenAPI
  documents and the organization, admin, MCP and OAuth, API key, JWT key set and change-password routes, and HIBP
  is on for the password routes.
- Both switches come only from the integration stage's own config. The stack refuses a stage that is not the
  integration stage when it carries any of the three bindings, `integrationSwitches` refuses them on any host other
  than the integration site's, and the Worker refuses to start an ordinary (non-trial) site that carries them.
  Tests: `packages/infra/test/StackDeclarations.test.ts` (production and staging bind none of them; the refusal) and
  `packages/access/host/test/IntegrationStage.test.ts`.
- `trial --prepare` also seeds an operator, `operator@inventory-trial.invalid`, in no organization, named by
  `AUTH_INTEGRATION_OPERATOR_EMAILS`. The admin and API key checks use only the seeded accounts.

## Checks added

Each is a command under `bun run beep app auth`, run by the workflow after `trial-directory`.

| Step | Command | What it checks |
| --- | --- | --- |
| 2 | `trial-reference` | Both OpenAPI documents are served (Authentication has `/sign-in/email`, the Inventory API has `/api/v1/system/status`), and one request on each base answers 200. A refused sign-in reads in Spanish for `es` and in English for an unshipped language, with its code unchanged. The last-login-method cookie reads `email` after a sign-in and still after a failed one. |
| 5 | `trial-challenge` | Without a challenge, password sign-in, username sign-in and both email-code routes answer 400 `MISSING_RESPONSE`. With a passed challenge, an unknown account is refused as 401 `INVALID_EMAIL_OR_PASSWORD`. Sign-up and password reset stay closed (404). Changing the reviewer's password to a breached one is refused as 400 `PASSWORD_COMPROMISED`, and the reviewer signs in again. |
| 7 | `trial-email-code` | A sign-in code read back from Resend is redeemed once, and its reuse is refused. An unknown address is answered 200 and its code refused. A password-reset code cannot set a breached password. A code past five minutes is refused as expired. |
| 8 | `trial-passkey` | In Chromium with a virtual authenticator, the reviewer adds a passkey on the stage's exact host, signs out, signs in with the passkey alone, and removes it. |
| 12 | `trial-operators` | An organization admin who is not a named operator is refused (403 `OPERATOR_FORBIDDEN`). The named operator's sign-in as Dana opens a session marked `impersonatedBy`, and stopping returns the operator's own session. |
| 15 | `trial-tokens` | The JWT key set holds a key. The session token route stays closed (404). The MCP authorization server's metadata names its token endpoint on the stage's own origin. |
| 17 | `trial-keys` | The Prairie admin issues a Prairie organization key. Reading it back does not show its secret. It is removed, and reading it again answers 404. |

## Rows not expressed, and why

| Step | Row | Why |
| --- | --- | --- |
| 2 | The Scalar page | The page is compiled out of production builds, and the stage is one. Both documents it reads are checked. |
| 2 | Test Utils' build refusal | A build fact, checked in CI, not on a stage. |
| 5 | An invalid or reused challenge refused | The always-pass secret accepts every token, so neither can be shown under it. The [Turnstile configuration test](../../../packages/access/host/test/TrialTurnstile.slow.test.ts) keeps covering them. |
| 6 | Username, Two Factor, Multi Session, One-Time Token | No check is written yet. The two-factor, multi-session and one-time-token routes are not on the trial handler's served list. |
| 7 | Address verification, email change, invitation delivery | Not written; the stage's accounts are verified, and invitations need the organization flow in step 11. "No account is created" for an unknown address is shown by the refusal only, without a database readback. |
| 7 | The whole check, until a read key exists | The stage's Resend key may send only. Reading a sent message (`GET /emails/{id}`) needs a key allowed to read. See "Needs Benjamin" in the pull request. |
| 8 | A preview origin refused | A real browser will not sign for an origin it is not on, so the refusal cannot be provoked from Chromium. |
| 11 | Teams, Team Permissions, Dynamic Access Control | There are two entry points (Better Auth's organization routes on PostgreSQL and the app's membership routes on D1), and every seeded account belongs to both organizations, so a team-scoped refusal has no honest subject yet. |
| 12 | The impersonation recorded in the activity table | Only the session's mark is read; the stage's activity store is not read from the workflow. |
| 15 | A token verified against the key set; consent revoked; the member removed | Each needs a registered OAuth client and a PKCE grant through the consent screen. |
| 17 | A read with the key; another organization's items refused | No HTTP route reads items with an API key yet. Agent Auth is not checked here. |
