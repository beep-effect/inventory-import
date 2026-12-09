---
type: History
title: "Hosted proof on main: provider accounts read, widget stage not started"
description: "The December 9 dispatch of the integration workflow from main: the provider check passed and the widget stage stopped before it allocated anything, because its Resend sender secrets are absent."
---

# Hosted proof on main: provider accounts read, widget stage not started

On 2026-12-09, `auth-integration.yml` was dispatched from `main` with `proof=widget-bindings`, under the
[decision for tonight's proofs](../decisions/2026-12-09-hosted-proofs-on-main-tonight.md).

- Run: [48288549277](https://github.com/beep-effect/inventory-import/actions/runs/48288549277), attempt 1, concluded
  `failure`
- Revision: `057db66dd988fa40eaa76a223327593e0315d39c` (`main`)

| Job | Result | Observed |
| --- | --- | --- |
| [Verify trial provider accounts](https://github.com/beep-effect/inventory-import/actions/runs/48288549277/job/148249620692) | success, 11:10:19 to 11:10:48 UTC | `bun run beep app auth trial-providers` printed "Verified the preview Cloudflare account and the free Neon organization." Distilled read the configured Cloudflare account and found the Neon organization on a free plan. |
| [Apply and read the dedicated widget stage](https://github.com/beep-effect/inventory-import/actions/runs/48288549277/job/148250249706) | failure, 11:11:00 to 11:11:26 UTC | The first guard, "Require the scoped sender and an unused stage", stopped with `AUTH_INTEGRATION_RESEND_FROM: Missing trial sender`. It failed before `alchemy state list`, the teardown reservation, both deploys, the provider readback and `trial-challenge`. |
| [Remove the dedicated stage and verify its resource IDs](https://github.com/beep-effect/inventory-import/actions/runs/48288549277/job/148250638126) | skipped | Skipped because the run reserved no stage (`started` was never set). |

## Why the stage did not start

The `auth-integration` environment holds two secrets (`CLOUDFLARE_API_TOKEN`, `NEON_API_KEY`) and two variables
(`CLOUDFLARE_ACCOUNT_ID`, `AUTH_INTEGRATION_NEON_ORG`), as read from GitHub's environment API at the time of the run.
`AUTH_INTEGRATION_RESEND_FROM`, `AUTH_INTEGRATION_MAILBOX` and `AUTH_INTEGRATION_RESEND_SEND_KEY` are absent. Neither
the repository nor the organization defines them. [The workflow stack](../../../packages/infra/src/AuthTrialWorkflow.stack.ts)
writes them only when the operator applies it with a fresh domain-scoped sending key. That apply has not happened.
The worker's approved vault holds no Resend operator key, Neon key or preview deploy token, so the agent could not
apply it or read Resend usage.

## Counts

| | Count |
| --- | ---: |
| Provider accounts read | 2 (Cloudflare account, Neon organization) |
| Stages deployed | 0 |
| Turnstile widgets, Workers, Hyperdrive configs and Neon projects created | 0 |
| Challenge requests sent to a deployed Worker | 0 |
| Emails sent | 0 |

## Free tiers and teardown

- Neon: free plan confirmed by the provider read. Usage was not read, and nothing was allocated.
- Resend: usage could not be read without the operator key. The run sent nothing, and the stage has no sending key.
- Cloudflare: nothing was deployed. No teardown was needed, so none ran. There is no provider readback beyond the
  failed step's position: it came before the first command that talks to Cloudflare.

## Steps this run could not prove

None of steps 2, 5, 6, 7, 8, 11, 12, 14, 15 or 17 has a hosted receipt from this run. The workflow on `main` has one
journey, `trial-challenge`. It checks a missing challenge on four routes, a refused invalid challenge and two closed
routes. It has no valid or replayed challenge, Have I Been Pwned, Scalar, account, Email OTP, Passkey, Teams, Admin,
SCIM, OAuth, MCP, API key or agent journey. Its jobs run only when `github.ref` is `main`, and the environment admits
only `main`. A journey added on a branch can therefore produce no proof until it is merged, and the merge gate is
frozen.
