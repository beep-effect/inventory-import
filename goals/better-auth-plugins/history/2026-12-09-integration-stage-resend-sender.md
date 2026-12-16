---
type: History
title: "Resend sender for the integration stage: key minted, not storable, revoked"
description: "The December 9 attempt to give the auth-integration environment its Resend sender: the operator key was found, a domain-scoped key was minted, 1Password refused the write, the key was revoked and the workflow stack was not applied."
---

# Resend sender for the integration stage: key minted, not storable, revoked

On 2026-12-09 the agent tried to give the `auth-integration` GitHub environment the three secrets that stopped
[run 48288549277](2026-12-09-hosted-proof-provider-and-widget-stage.md): the sender, the mailbox and a domain-scoped
sending key. That run is the one dispatched under [tonight's decision](../decisions/2026-12-09-hosted-proofs-on-main-tonight.md).

## What ran

| Time (UTC) | Action | Result |
| --- | --- | --- |
| 12:03:32 | `bun run beep app auth trial-inbox`, using the operator key | The configured domain was verified for sending and receiving. The usage counters are in the table below. |
| 12:03:44 | `POST /api-keys`: `sending_access`, restricted to the verified domain's ID | Resend issued key `172459f8-fc82-418f-9207-fa50201eb374`. The response was piped into `op item create` on stdin, so the token was never printed or passed as an argument. |
| 12:03:44 | `op item create --vault BEEP_SECRETS -` | Refused: `Permission: (101) You do not have permission to perform this action`. |
| 12:04 | `DELETE /api-keys/172459f8-…` | HTTP 200. Afterwards the key list held only the account's three earlier keys. |
| 12:04 | `op-doctor` | Every check passed. The guest's service account is read-only by design, so the refusal is expected. |
| 12:10:11 | `bun run beep app auth trial-inbox` | The counters had not changed. |

The operator key is `op://BEEP_SECRETS/BEEP_SECRETS/CLOUD_RESEND_API_KEY`. The worker reaches it read-only.

## Resend usage

| Window | Before (12:03:32) | After (12:10:11) | Limit |
| --- | ---: | ---: | ---: |
| Daily used | 0 | 0 | 100 |
| Monthly used | 10 | 10 | 3,000 |

No email was sent. Minting and revoking a key used no quota, and no billing prompt appeared.

## Why the workflow stack was not applied

`packages/infra/src/AuthTrialWorkflow.stack.ts` writes the three secrets only when it is given a sending key. A key
held nowhere but a GitHub secret would break the rule that secrets live in 1Password, so the key was revoked and the
apply did not run. Two more inputs are also missing on this guest:

- No `inventory-preview` Alchemy profile exists here. Only `default` does.
- The same apply also rewrites the environment's `CLOUDFLARE_API_TOKEN` and `NEON_API_KEY`. The values this guest can
  read (`CLOUD_CLOUDFLARE_ACCOUNT_IAC_TOKEN`, `CLOUD_NEON_API_KEY`) cannot be matched to the preview token and the
  dedicated free-organization key that [December 5](2026-12-05-hosted-trial-provider-check.md) supplied. Applying them
  could replace working, narrower credentials.

## DNS

None was needed. When `AUTH_INTEGRATION_RESEND_FROM` is set, the stage takes `trialResend` and never builds
`trialEmail`. The site Worker runs on its `workers.dev` address with no custom domain and no Cloudflare sending
subdomain. That makes `AUTH_INTEGRATION_ZONE` unnecessary, and the workflow-stack apply itself writes only GitHub
environment settings.

## What it takes to finish

An operator with write access to 1Password mints the key into an item, using the same `POST /api-keys` body. They
then run the plan and deploy from [the provider check](2026-12-05-hosted-trial-provider-check.md) with
`AUTH_INTEGRATION_RESEND_SEND_KEY`, `AUTH_INTEGRATION_RESEND_FROM` and `AUTH_INTEGRATION_MAILBOX` set. The guest can
do it if its service account is given write access to one vault.

## The sender is in place

Later on 2026-12-09 the sending key was minted from DankStation into the 1Password item
`op://beep-dev-secrets/Inventory auth-integration Resend sender/…`. `AuthTrialWorkflow` was applied at 13:29:07Z: three
creates, and every other entry was a no-op. The stage's mailbox is `delivered@resend.dev`.
