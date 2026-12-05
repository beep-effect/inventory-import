---
type: History
title: "Account features on main after the December 5 merges"
description: "Revisions for username, browser handoff, multi-session, authenticator, passkey and integration-stage changes, with their outstanding hosted proofs."
---

# Account features on main after the December 5 merges

The merge commits below are ancestors of `742e49eccf931d6bf948d2632752836004735ce0` on main. The deployment and browser checks have different entry points. GitHub Actions browser jobs start a disposable Inventory stack. The dedicated provider trial runs through a separate, main-only workflow on Cloudflare and Neon.

| Change on main | Evidence still needed |
| --- | --- |
| The account menu has username, passkey and authenticator settings. Password sign-in accepts email or username. The private username registry owns each normalized claim. [#1247](https://github.com/beep-effect/inventory-import/pull/1247) | A browser receipt for rename, collision and released-name ownership. Passkey enrollment, removal and refusal on another origin. Authenticator enrollment, recovery-code reuse refusal and browser trust after sign-out. |
| A member can issue a one-time code and redeem it on another browser. [#1259](https://github.com/beep-effect/inventory-import/pull/1259) | A hosted receipt for the receiving account, independent expiry and sign-out, and refusal of a reused, expired or revoked handoff. |
| The account menu can switch sessions and sign out every account on the current browser. [#1263](https://github.com/beep-effect/inventory-import/pull/1263) | A hosted receipt for switching, a stale tab, removing one session and preserving a separate browser's session. |
| The recovery decisions specify whose sessions and trust grants an operator reset clears, and who can read the entry. [#1284](https://github.com/beep-effect/inventory-import/pull/1284) | Implement and exercise the named operator's reset. Verify the recovered member loses access everywhere, another member keeps their session and the activity stays private to the member and named operators. |
| The integration trial has challenge handling, inbox usage readback, a widget deployment workflow and run-bound teardown verification. [Challenge handler](https://github.com/beep-effect/inventory-import/pull/1225), [inbox readback](https://github.com/beep-effect/inventory-import/pull/1240), [workflow](https://github.com/beep-effect/inventory-import/pull/1267), [removal verification](https://github.com/beep-effect/inventory-import/pull/1224) | The [provider account check](https://github.com/beep-effect/inventory-import/actions/runs/47507186709/job/145634038259) read both providers. Widget creation, hosted sign-in, observed usage and final provider removal need receipts for the same deployment and run. |

The [earlier inbox trial](../../auth-provider-foundations/history/2026-12-05-inbox-trial-receipt.md) records a delivered code, Dana's hosted session and teardown of that deployment. The [Resend capacity read](2026-12-05-resend-capacity-before-hosted-proofs.md) records account-wide usage before these new proofs. Both records retain their original deployment and time boundaries.
