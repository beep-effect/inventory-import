---
type: History
title: "Sign-in by emailed code, locally"
description: "The delivery port, its synthetic mailbox and Better Auth's email-code plugin confined to existing accounts, with their regression proof."
---

# Sign-in by emailed code, locally

Run `bun run --cwd packages/access/host test:slow test/SignInCode.slow.test.ts`. It drives Better Auth 1.7.29's own `/api/auth` routes over the memory adapter, with the site's options and the code sign-in added. No mail leaves the machine. [Executable proof](../../../packages/access/host/test/SignInCode.slow.test.ts)

## What was built

| Piece | Where |
| --- | --- |
| The message: an existing account's address and a six-digit code, both `Redacted` once decoded | [SignInCode.value.ts](../../../packages/access/domain/src/Session/values/SignInCode.value.ts) |
| The port `SignInCodeDelivery`, its refusal `SignInCodeUndelivered` and the synthetic layer, which keeps each message for `SyntheticMailbox` to read back | [SignInCodeDelivery.port.ts](../../../packages/access/domain/src/Session/SignInCodeDelivery.port.ts) |
| `withSignInCodes`: Better Auth's `emailOTP` plugin with sign-up off, codes stored hashed, five minutes, three wrong tries, sign-in codes only | [AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts) |
| `signIn` takes `signInCodes`; the deployed Worker passes none, so no deployed stage serves the code routes yet | [SignIn.route.ts](../../../packages/access/host/src/SignIn.route.ts), [worker.main.ts](../../../apps/inventory/src/server/worker.main.ts) |

The model Worker is unchanged: it builds from `authRules`, never `withSignInCodes`, and answers no `/api/auth` route. The plugin's other routes (address verification, password reset and email change by code, and checking a code without signing in) are closed with `disabledPaths`. A code of another kind is never handed to the provider.

## What the test observed

| Case | Answer | State after |
| --- | --- | --- |
| Approved account (address verified, as seeded) asks with its address in mixed case | 200 | One message in the synthetic mailbox; the verification row holds a hash, not the digits |
| It signs in with that code | 200 and a session cookie | One session, opened in its earliest of two organizations; its password account and user row unchanged |
| The same code again | 400 `INVALID_OTP` | Still one session |
| A code redeemed five minutes and a second later (Date moved for that one call) | 400 `OTP_EXPIRED` | No session |
| An unknown address asks | 200, the same body as a known one | Nothing sent |
| The unknown address redeems the known account's code, or a guess | 400 both | No user made, no session |
| A `forget-password` or `email-verification` code is asked for | 200 | Nothing sent; `/email-otp/reset-password` answers 404 |
| The provider refuses | 200, the same as any address | The log reads `SignInCodeUndelivered`, never the address |
| Every console line during ask, wrong code and sign-in; every response body; the kept message printed and formatted | | No line, body or print holds the code; none holds the address |
| An account whose address was never verified asks for a code | 200, the same as an unknown address | Nothing sent |
| It signs in with the right code (a known code put in place of the one Better Auth stored and never sent) | 400 `INVALID_OTP`, the same as an unknown address | Its password, its earlier session and its unverified address are unchanged |

## Verified accounts only

Better Auth's own rule for an unverified account (every account made by sign-up) deletes its password and ends its sessions at its first code sign-in. Benjamin chose [verified accounts only](../../../decisions/2026-12-04-email-codes-serve-verified-accounts-only.md): such an account is sent no code, and a hook before `/sign-in/email-otp` refuses it with the answer an unknown address gets, before Better Auth checks the code. With the hook taken out, the same test signs the account in with the right code, so the test checks the hook.

The integration stage's provider, its sender readiness, inbox delivery and the sign-in screen's code form are steps 6 and 7. Unknown provider availability and account entitlements stay unverified.

On the integrated PR at `149fadaea`, hosted CI ran all eight cases in `SignInCode.slow.test.ts`, including the correct-code refusal and checks on the unverified account’s password and earlier session. The suite took 1.27 seconds. [Hosted test output](https://github.com/beep-effect/inventory-import/actions/runs/47282762928/job/144872510843)

With the integration Worker wiring on `d7ed0320a`, the same hosted suite ran all eight cases in 953 ms and `ScimUpgrade.slow.test.ts` passed in 4.30 seconds. The latter redeemed a synthetic code through the stage handler and read the surviving Northline member. The job separately flagged SQLite migration discovery reading the trial’s PostgreSQL declarations. [Hosted test output](https://github.com/beep-effect/inventory-import/actions/runs/47286135922/job/144883285574)

On `4adfe1a3c` all eight email-code cases passed in 1.12 seconds. The stage migration comparison in the separate upgrade case found a difference in SQL statement order between the build-time and test-time module loaders. The fixture compares the complete statement multiset and executes the actual migration in its deployment order. [Hosted test output](https://github.com/beep-effect/inventory-import/actions/runs/47288413760/job/144891421413)
