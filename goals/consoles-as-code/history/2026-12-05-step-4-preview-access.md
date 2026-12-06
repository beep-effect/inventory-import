---
type: History
title: "Step 4, preview Access and the redirect: what reads back today"
description: "Preview Access, sign-up allowlist and the HTTPS redirect as code and as served, read through a minted Cloudflare token."
---

# Step 4, preview Access and the redirect: what reads back today

## Already code

`packages/infra/src/Inventory.stack.ts` gives each preview Worker its own Access application (made and removed with it)
whose policy names the emails of `PREVIEW_ACCESS`, and passes the sign-up list as `SIGN_UP`. So preview Access and the
sign-up allowlist are in Alchemy already; nothing was moved.

## Account changes

| When (UTC) | Where | Change |
| --- | --- | --- |
| 2026-12-06 01:11 | Cloudflare user `elpresidank@pm.me` | Minted `Cloudflare preview readback token 2026-12-05` (20 minutes; Access: Apps and Policies Read, Workers Scripts Read, Access: Organizations Read on the preview account), revoked at 01:13. Afterwards the user's only active token is the minter. |
| 2026-12-06 01:11 | 1Password `BEEP_SECRETS` | `Cloudflare preview readback token 2026-12-05` (item `kahpyu3sopyetqj5qqmci6lkjy`), now revoked. |

## Readback (preview account `29979135…`, 2026-12-06 01:11 UTC)

- Zero Trust organization: `political-ontology-previews`, auth domain `political-ontology-previews.cloudflareaccess.com`.
- 14 Access applications named `inventory-Access-pr-<n>-…`, each self-hosted with destinations of type `worker` and
  `preview_worker` and one allow policy of three `email` rules. Ten of them belong to pull requests long merged or
  closed (227, 1004, 1027 to 1039); their Workers are still deployed. Removing them removes preview D1 databases too,
  which is not done here.
- Workers include `inventory-website-staging-…` and `inventory-modelworker-staging-…`: staging still runs in the
  preview account, which the [staging isolation decision](../../../explorations/ideal-architecture/decisions/2026-12-04-isolate-staging-from-pull-request-previews.md)
  moves to an account of its own.

## Served

| Request | Answer |
| --- | --- |
| `https://inventory-website-pr-1369-….elpresidank.workers.dev/` | 302 to `political-ontology-previews.cloudflareaccess.com/cdn-cgi/access/login/…` |
| `http://inventory-website-pr-1369-….elpresidank.workers.dev/` | 301 to the `https://` address |
| `https://inventory-website-staging-….elpresidank.workers.dev/` | 200, no Access |
| `http://inventory-website-staging-….elpresidank.workers.dev/` | 200, no redirect |

The preview witnesses Access and the HTTP-to-HTTPS redirect. Staging serves plain HTTP and has no Access; whether
staging should sit behind Access is not recorded in this packet.

## Not done

- The production HTTPS redirect: it is a production zone setting, so it goes through the production approval gate.
- A working email PIN: it needs an inbox on the allowlist.
- The agent-written staging admin item, the dedicated staging account and stage, and a preview-token rotation that
  reruns staging setup. The staging account does not exist under this login; creating an account is a step for
  Benjamin's choice (it may carry a plan).
