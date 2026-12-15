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

## The production HTTPS redirect, as code (2026-12-06)

Benjamin chose to have the redirect added to the production stack, and to approve its apply himself
([decision](../../../explorations/agent-autonomy/decisions/2026-12-06-the-https-redirect-is-added-as-code-and-benjamin-approves-the-apply.md)).
Nothing was applied.

Read first, through the production profile's Cloudflare login (2026-12-06 01:37 UTC), on zone `beep-effect.com`
(`82866058…`, Free plan):

| Request | Answer |
| --- | --- |
| `http://inventory.beep-effect.com/` | 200, no redirect |
| `http://beep-effect.com/` | 200, no redirect |
| setting `always_use_https` | `off` |
| `http_request_dynamic_redirect` entrypoint | one rule, `alchemy:worker:beepeffectweb-website-prod-…:redirect:www.beep-effect.com` (www to the apex), written by the beep-effect website's Worker |
| Page Rules | none |

So the redirect could not be the first shape tried, a `Cloudflare.Ruleset.Ruleset` on that phase: the resource owns
the whole phase entrypoint, its plan read "adopted", and its apply would have replaced the website's www rule. The
zone-wide `always_use_https` setting would also change the apex and www. `Inventory.stack.ts` now declares, for the
production plan only, a `Cloudflare.PageRule.PageRule` "HttpsRedirect" on the looked-up zone: target
`http://inventory.beep-effect.com/*`, action Always Use HTTPS. It is a record of its own and touches no other rule.
Page Rules are Cloudflare's legacy product (the Free plan allows three); Benjamin chose this shape
([decision](../../../explorations/agent-autonomy/decisions/2026-12-06-the-https-redirect-is-a-host-scoped-page-rule.md)). `GitHub.stack.ts` gives the production deploy token Page Rules Write, so a CI production deploy can read
and keep the rule; that token changes when the GitHub stack is next applied (step 3).

Plan, a dry run (`DEPLOY_WITHOUT_MODEL_KEY=true bunx alchemy plan --stage prod --profile inventory-production
--include HttpsRedirect --detailed`): "Plan: 1 to create", `[HttpsRedirect] create`, actions `always_use_https`,
target `http://inventory.beep-effect.com/*`, zone `82866058…`. The same plan without `--include` lists seven other creates
and two updates (the model Worker, its bindings, the backfills, `Database`, `Website`), none of them from this change,
so the apply must keep `--include HttpsRedirect`:

```sh
DEPLOY_WITHOUT_MODEL_KEY=true bunx alchemy deploy --stage prod --profile inventory-production --include HttpsRedirect
```

That apply is Benjamin's. Afterwards `curl -I http://inventory.beep-effect.com/` should answer 301 to the `https://`
address, and `http://beep-effect.com/` should still answer as before.

## Staging waits on Benjamin

Benjamin creates or names the staging Cloudflare account
([decision](../../../explorations/agent-autonomy/decisions/2026-12-06-benjamin-names-the-staging-account.md)). No account
was created. Until he names it, the staging part of this step waits: the staging stack and its Access policy, the
agent-written staging admin item, the dedicated stage, and a preview-token rotation that reruns staging setup. The
GitHub stack's apply (step 3) waits on the same account.

## Not done

- The production redirect's apply: Benjamin's.
- A working email PIN: it needs an inbox on the allowlist.
- Everything under "Staging waits on Benjamin".

## 2026-12-09: Benjamin names the staging account

Benjamin named the existing account "Inventory Import Staging" by dialog, with a screenshot of his dashboard
([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-benjamin-names-inventory-import-staging-as-the-staging-account.md)).
It is the account the security audit made on 2026-12-04
([its record](../../security-audit/history/2026-12-04-staging-account.md)). No token was minted: the audit's deploy token
reaches it.

| What | Where |
| --- | --- |
| Account | "Inventory Import Staging", standard, ID `86180979…` |
| Account ID | `op://beep-dev-secrets/Inventory Import Staging deploy/Section_aw4e5uw7nd2uf2qg5jgxnbfbwa/account-id` |
| Deploy token | `op://beep-dev-secrets/Inventory Import Staging deploy/password` |
| Staging test account password | `op://beep-dev-secrets/Inventory Import Staging test account password/password` |

The three references are now `STAGING_CLOUDFLARE_ACCOUNT_ID`, `STAGING_CLOUDFLARE_API_TOKEN` and
`STAGING_TEST_ACCOUNT_PASSWORD` in the ignored `packages/infra/env/op.env.local`.

Readback with the deploy token (2026-12-09, about 18:25 UTC):

| Request | Answer |
| --- | --- |
| `GET /accounts/86180979…/tokens/verify` | active, no expiry |
| `GET /accounts/86180979…` | name "Inventory Import Staging", type standard |
| Workers scripts | none |
| Durable Object namespaces | none |
| D1 databases | one, `inventory-staging-restore-rehearsal-20261205` (the audit's restore rehearsal) |
| Access | not enabled |
| workers.dev subdomain | none yet |

The staging plan declares no Access application (`StagingPlan.access` is not given) and serves on workers.dev, so
Zero Trust is not needed for staging. The token minter's user is not a member of this account: a probe to mint a
five-minute read token for it answered code 1001, "Don't have access", and nothing was created. Its deploy token
stays the one credential that reaches it.

The GitHub stack plan, rerun with the real staging values in place of the stand-ins (same command as on 2026-12-09
in [step 3](2026-12-05-step-3-github-settings.md)), reads "Plan: 10 to create, 13 to update, 5 to adopted", the same
shape as before: `Staging` created, `StagingCloudflareAccount`, `StagingCloudflareToken` and
`StagingTestAccountPassword` updated, `StagingPreviewAccountBoundary` and `StagingProductionAccountBoundary`
created. Its apply stays Benjamin's. The isolated staging cutover goes on under
[its plan](../../security-audit/PLAN.md#staging-cutover), with `STAGING_DEPLOY_ENABLED` left unset.

## December 15 follow-up

The [staging support inquiry](2026-12-15-staging-support.md) records the authorization and submission status.

The [preview and staging readback](2026-12-15-preview.md) covers anonymous redirects, agent access and the
remaining verification holds.

The [isolated staging CPU check](2026-12-15-staging-cpu.md) records Cloudflare's Free plan refusal.
