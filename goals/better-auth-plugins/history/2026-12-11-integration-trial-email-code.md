---
type: History
title: "Email OTP and invitation delivery hosted checks (step 7)"
description: "Hosted auth-integration.yml run 48867670519 proof for step 7 (trial-email-code: address verification, email change, password reset with HIBP refusal, invitation delivery, sign-in code reuse/expiry/unknown refusals) after PR #1736, and verified teardown."
---

# Email OTP and invitation delivery hosted checks (step 7)

On 2026-12-11, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`3f6d9ed99a65b56b3204b66f2ce82692b94e6404`) in run [`48867670519`](https://github.com/beep-effect/inventory-import/actions/runs/48867670519), completing the hosted proof for Step 7 (`Email OTP` remaining flows and `Organization` invitation delivery).

## Implementation landed before this run

- **Step 7 Email OTP & invitation checks (PR [#1736](https://github.com/beep-effect/inventory-import/pull/1736), `3f6d9ed99a65b56b3204b66f2ce82692b94e6404`):**
  - Extended `apps/inventory/src/server/SignInCodeDelivery.layer.ts` so a plain `@resend.dev` test mailbox also admits labeled sink recipients (`delivered+<label>@resend.dev`) via `allowedTrialRecipient`, verified in `apps/inventory/test/server/TrialMail.test.ts`.
  - Seeded the seventh synthetic identity (`usr_unverified`, `emailVerified = false`) on both D1 and PostgreSQL in `apps/inventory/cli/src/commands/Auth/AuthTrial.command.ts` with idempotent readback accepting pre-journey (`+verify`, unverified) and post-journey (`+changed`, verified) states.
  - Extended `bun run --silent beep app auth trial-email-code` (`apps/inventory/cli/src/commands/Auth/AuthTrialEmailCode.command.ts`) to cover unverified sign-in/reset refusals with `assertNoCodeDelivered` Resend mailbox verification, address verification, email change, password reset with Have I Been Pwned breached-password refusal and sign-in, Prairie organization invitation delivery, unknown-address non-creation, and five-minute expiry refusal, plus twin tests in `apps/inventory/cli/test/TrialEmailCode.test.ts`.
- **Screens:** No `access-web` screens were seen on screen in this run; SPEC lines 37 and 55 specify hosted API and delivery proofs rather than hosted browser checks.

## Hosted run `48867670519`

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `3f6d9ed99a65b56b3204b66f2ce82692b94e6404`
- Job 1 ([`150275315586`](https://github.com/beep-effect/inventory-import/actions/runs/48867670519/job/150275315586)): `Verify trial provider accounts` — `success` (`20:20:05Z`–`20:20:40Z`)
- Job 2 ([`150275720558`](https://github.com/beep-effect/inventory-import/actions/runs/48867670519/job/150275720558)): `Apply the integration stage and run its plugin checks` — `success` (`20:20:43Z`–`20:40:43Z`)
- Job 3 ([`150288274741`](https://github.com/beep-effect/inventory-import/actions/runs/48867670519/job/150288274741)): `Remove the dedicated stage and verify its resource IDs` — `success` (`20:40:48Z`–`20:43:02Z`)

### Observed checks (step 7)

1. **`bun run --silent beep app auth trial --prepare`** (`20:22:32Z`)
   - `Prepared the seven synthetic identities and the Prairie directory binding.`
2. **`bun run --silent beep app auth trial-email-code`** (`20:31:18Z`–`20:40:41Z`)
   - `Resend delivered Dana's sign-in code to the mailbox and returned its text.`
   - `Redeemed the code once (HTTP 200); the second use was refused (HTTP 400 INVALID_OTP).`
   - `An unknown address got the same answer, and its sign-in by code was refused: no account opened.`
   - `Verified address verification for unverified member (unverified sign-in/reset refused, wrong code refused, verification redeemed once, reuse refused, sign-in unlocked).`
   - `Verified email change by code (missing and wrong current codes refused, new-address code redeemed once, reuse and in-use address refused).`
   - `The reset by code refused a breached password (HTTP 400 PASSWORD_COMPROMISED).`
   - `Reset Dana's password by code (HTTP 200), refused code reuse (HTTP 400 INVALID_OTP), and signed in with the new password.`
   - `Delivered a Prairie organization invitation through Resend and verified its organization name and invitation id.`
   - `A code redeemed after its five minutes was refused (HTTP 400 OTP_EXPIRED).`

Step 7 (`Email OTP` remaining flows and `Organization` invitation delivery) now has hosted integration evidence for every check required by [SPEC.md](../SPEC.md) lines 37, 38, and 55 and moves to `done`.

## Teardown readback

Job [`150288274741`](https://github.com/beep-effect/inventory-import/actions/runs/48867670519/job/150288274741) downloaded artifact `trial-readback-48867670519-1` (ID `16566566836`, digest `sha256:37674595d31852a93d14437776922bdc55ef813357e18e1bdf5eb29fcb87dffc`), destroyed `auth-integration`, and ran `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- Site Worker: `inventory-website-auth-integration` (`inventory-website-auth-integration.elpresidank.workers.dev`) — `Absent`
- Model Worker: `inventory-modelworker-auth-intq7tnlyseshjldy25vgxvylzd` — `Absent`
- D1 database: `fc436338-112b-4b07-b02e-0488128ad55d` — `Absent`
- Hyperdrive: `44ff3ab116cf46a9b836ef0093c5edea` — `Absent`
- Neon project: `sweet-river-37317872` (parent branch `br-snowy-dust-avteinqy`, child branch `br-fragrant-silence-av8boanl`) — `Absent`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
