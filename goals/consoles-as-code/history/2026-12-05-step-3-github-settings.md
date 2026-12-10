---
type: History
title: "Step 3, GitHub settings: readback, cache probes and why the stack is held"
description: "The GitHub settings read back through the beep-agents App, the cross-team cache probe, and the cause of issue 1157's twelve replaces."
---

# Step 3, GitHub settings: readback, cache probes and why the stack is held

The GitHub settings are already code: `packages/infra/src/GitHub.stack.ts` declares the environments, their secrets and
variables, the cache variables and read secret, the `turbo-cache-write` environment and the rulesets. What step 3
still needs is a deploy of that stack, and the deploy is held by
[issue 1157](https://github.com/beep-effect/inventory-import/issues/1157). This step found why, read the live settings
back, and ran the cache probes that need no push.

## Account changes

| When (UTC) | Where | Change |
| --- | --- | --- |
| 2026-12-06 01:06 | 1Password `BEEP_SECRETS` | `beep-agents step-3 readback token 2026-12-05` (item `vzco6zybx7our4mpnhsjo6vfmm`): a read-only installation token, expired by 02:06. |

No GitHub or Cloudflare setting was changed. The state store was read with `--read-only`.

| When (UTC) | Where | Change |
| --- | --- | --- |
| 2026-12-06 01:35 | Alchemy state of `inventory-github/prod` (production profile's Cloudflare state store) | `alchemy state rm` of the twelve stale records below ([decision](../../../explorations/agent-autonomy/decisions/2026-12-06-stale-github-stack-records-are-removed-and-re-adopted.md)). Nothing on GitHub was touched. |

## Why the plan replaces twelve resources

`bunx alchemy state read --read-only --profile inventory-production -c packages/infra/src/GitHub.stack.ts
inventory-github/prod/<resource>` shows every one of the twelve half-way through a replacement that began when the
repository moved from `kriegcloud` to `beep-effect`: the record holds the current generation with owner
`beep-effect` and an `old` generation with owner `kriegcloud`. `@alchemy.run/github` replaces a `Repository`,
`Environment`, `Variable` or `Secret` when the owner changes.

| Resources | State | Old generation's removal policy |
| --- | --- | --- |
| `Repository` | `replaced` | `retain` |
| `Production`, `Staging`, `Preview`, `TurboCacheWrite` (environments) | `replaced` | `destroy` |
| `TurboCacheApi`, `TurboCacheTeam` (variables), `TurboCacheReadToken` (secret) | `replaced` | `destroy` |
| `Main`, `ReferencePoint`, `ReleaseBranches`, `ReleaseTags` (rulesets) | `replacing` | `retain` |

For a `replaced` record whose diff is a no-op, the plan prints `replace` and Apply only finishes the clean-up of the old
generation (`alchemy/src/Plan.ts`, the `oldState.status === "replaced"` branch; `Apply.ts`, "this pass only needs GC").
For the `Repository` that is harmless: its old generation is retained. For the seven with `destroy`, the clean-up
deletes the old generation, addressed as `kriegcloud/inventory-import`, and GitHub still answers that path for the moved
repository: `gh api repos/kriegcloud/inventory-import/environments` lists `auth-integration`, `preview`, `production`,
`staging` and `turbo-cache-write`. So a deploy would very likely delete the live `production`, `staging`, `preview` and
`turbo-cache-write` environments with their secrets, and the cache variables and read secret. Not tried, and it must
not be: deleting a resource that holds data is a hard stop.

The four rulesets are `replacing`, so their new generation may not exist in state at all; their plan was not read
further.

## Readback through the App (2026-12-06 01:06 UTC)

With a token narrowed to administration, environments, actions_variables, secrets, merge_queues and actions read:

- Repository: public, default branch `main`.
- Environments: `production` (required reviewer `kriegcloud`, branch `main`; secrets `CLOUDFLARE_API_TOKEN`, `SIGN_UP`;
  variables `CLOUDFLARE_ACCOUNT_ID`, `DEPLOY_WITHOUT_MODEL_KEY`), `preview` (no rules; secrets `CLOUDFLARE_API_TOKEN`,
  `PREVIEW_ACCESS`, `PREVIEW_TEST_ACCOUNT_PASSWORD`; variable `CLOUDFLARE_ACCOUNT_ID`), `staging` (branch `main`;
  secrets `CLOUDFLARE_API_TOKEN`, `PREVIEW_TEST_ACCOUNT_PASSWORD`, `SIGN_UP`; variables `CLOUDFLARE_ACCOUNT_ID`,
  `DOCS_PUBLIC_HOSTNAME`), `turbo-cache-write` (branches `main` and `gh-readonly-queue/main/*`; secret
  `TURBO_CACHE_WRITE_TOKEN`), `auth-integration` (branch `main`; secrets `CLOUDFLARE_API_TOKEN`, `NEON_API_KEY`).
- Repository variables `TURBO_CACHE_API` (`https://beep-turbo-cache.beep-effect.workers.dev`) and `TURBO_CACHE_TEAM`
  (`inventory`); repository secret `TURBO_CACHE_READ_TOKEN`. This is the acceptance's "repository variables, the read
  secret and main-only write environment".
- Rulesets: `main` (28105025: deletion, non-fast-forward, pull request, required checks "Check, test and build" and
  "Proofs and search of the model", merge queue `MERGE`, `ALLGREEN`, build 5, merge 1 to 5, no bypass), `merge queue
  branches` (28833065), `reference point` (28639534), `release branches` (28105026), `release tags` (28105027), all
  active. The queue's build width reads 5, as `GitHub.stack.ts` on main declares.

The environments `auth-integration` and the `staging` variable `DOCS_PUBLIC_HOSTNAME` are not in `GitHub.stack.ts`.

## Cache probes (2026-12-06 01:10 UTC)

Against `https://beep-turbo-cache.beep-effect.workers.dev` with the `inventory` team's tokens, for an artifact hash
that does not exist:

| Request | Read token | Write token | No token |
| --- | --- | --- | --- |
| `GET /v8/artifacts/<hash>?slug=inventory` | 404 | 404 | 401 |
| `GET /v8/artifacts/<hash>?slug=beep` (another team) | 403 | 403 | 401 |
| `PUT /v8/artifacts/<hash>?slug=inventory` | 403 | not sent | not sent |
| `PUT /v8/artifacts/<hash>?slug=beep` | not sent | 403 | not sent |
| `GET /v8/artifacts/status?slug=inventory` | 200 | | |

The cross-team 403 is witnessed for both tokens. The workstation-to-CI replay is not: it needs a local write followed
by a CI run of the same commit, which waits on a push.

## Issue 1157: stale records removed (2026-12-06 01:35 UTC)

Benjamin chose to remove the stale records and re-adopt the live resources. Before the removal the masked state
(`state read --read-only -r`, secret values shown as `<redacted>`) was kept out of the repository at
`.scratch/consoles-as-code/inventory-github-prod-state-2026-12-06-before-rm.masked.json` in the main checkout
(sha256 `29fb8b05…`). Alchemy has no `state write`, so it is a record of what was removed, not a restore point; the
secret values it held are the 1Password items the stack reads.

Removed, each with `bunx alchemy state rm --profile inventory-production -c packages/infra/src/GitHub.stack.ts
inventory-github/prod/<name>`, each answering "Deleted state at …": `Main`, `ReferencePoint`, `ReleaseBranches`,
`ReleaseTags`, `Repository`, `Production`, `Staging`, `Preview`, `TurboCacheWrite`, `TurboCacheApi`,
`TurboCacheTeam`, `TurboCacheReadToken`. The fifteen other records were kept.

### The plan before and after

A full plan of this stack cannot be made with real inputs yet: the stack refuses without a staging account distinct
from preview and production, and that account waits on Benjamin (step 4). The plan below was made as a dry run
(`bunx alchemy plan --adopt --stage prod --profile inventory-production packages/infra/src/GitHub.stack.ts`) with real
values for everything else and three stand-ins: `STAGING_CLOUDFLARE_ACCOUNT_ID`, `STAGING_CLOUDFLARE_API_TOKEN` and
`STAGING_TEST_ACCOUNT_PASSWORD`. Production's and the preview's account ids came from the state's variables,
`PRODUCTION_APPROVER` was `kriegcloud` and `DEPLOY_WITHOUT_MODEL_KEY` `true`, as the live environment holds. Nothing
was applied. `--adopt` is needed: the `merge queue branches` ruleset is live but has no record, and a ruleset found by
name is reported as not owned.

| | Before the removal | After |
| --- | --- | --- |
| Summary | 2 create, 1 update, 1 adopt, 15 replace | 10 create, 12 update, 5 adopt, 0 replace, 0 delete |
| The four rulesets of 1157 | replace | adopt, no declared property change |
| `MergeQueueBranches` ruleset | adopt | adopt |
| `Repository`, the four environments, `TurboCacheApi`, `TurboCacheTeam`, `TurboCacheReadToken` | replace | create |
| Secrets and variables under the environments | noop | update (the environment is known only after apply) |

"Create" here takes over the live setting, it does not make a second one: these providers have no `read`, and their
create looks first. `Environment` is GitHub's create-or-update PUT, `Variable` reads the variable and patches it,
`Secret` is a PUT, and `Repository` finds the repository by name and only syncs `deleteBranchOnMerge`
(`node_modules/@alchemy.run/github/src/*.ts`, `reconcile`). The environment settings declared match the live ones
read back above.

What an apply would change, beyond adopting:

- The `main` ruleset: the stack declares three required checks, "Check, test and build", "Proofs and search of the
  model" and "Not held"; the live ruleset requires the first two only (read 2026-12-06 01:37). Adopting writes the
  third. It is main's own code (`requiredChecks`), and `hold.yml` runs the job.
- Staging: the stack writes `STAGING_CLOUDFLARE_ACCOUNT_ID`, `STAGING_CLOUDFLARE_API_TOKEN`, `STAGING_TEST_ACCOUNT_PASSWORD`
  and the two account-boundary variables where the live `staging` environment holds `CLOUDFLARE_ACCOUNT_ID` (the
  preview account), `CLOUDFLARE_API_TOKEN` and `PREVIEW_TEST_ACCOUNT_PASSWORD`. These are the staging isolation
  decision's change, made with the real staging values only.
- `ProductionDeployToken`: Page Rules Write added for the production HTTPS redirect (step 4).

## What step 3 still needs

- The apply, with `--adopt`, once Benjamin has named the staging account: it is the same plan with the stand-ins
  replaced, and it must again read no replace and no delete before it runs.
- `auth-integration` and `DOCS_PUBLIC_HOSTNAME` brought into the stack, or recorded as left out.
- The workstation-to-CI replay.

## 2026-12-09: the state store upgrade and a second plan

Benjamin chose to see a plan before any apply
([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-the-github-stack-is-planned-and-shown-before-it-is-applied.md)).
The first attempt stopped before it read any state. The production profile's Cloudflare state store,
`alchemy-state-store`, was at v10, and the Alchemy pinned since #1412 expects v11. Benjamin chose to upgrade it:
`bunx alchemy state bootstrap --backend cloudflare --profile inventory-production` adopted the Worker and reported
`adopted (…, 11)`. After the upgrade, `alchemy state ls` still listed the stack's records under
`inventory-github/prod`, 14 of them.

The plan was a dry run, `bunx alchemy plan --adopt --stage prod --profile inventory-production
packages/infra/src/GitHub.stack.ts`. Production's account id came from the stack's state, `PRODUCTION_APPROVER` was
`kriegcloud` and `DEPLOY_WITHOUT_MODEL_KEY` was `true`. The three staging values were stand-ins again, since the
staging account still waits on Benjamin. Nothing was applied.

| | 2026-12-06 | 2026-12-09 |
| --- | --- | --- |
| Summary | 10 create, 12 update, 5 adopt, 0 replace, 0 delete | 10 create, 13 update, 5 adopt, 0 replace, 0 delete |
| Adopt | the four rulesets of 1157, `MergeQueueBranches` | `Main`, `MergeQueueBranches`, `ReferencePoint`, `ReleaseBranches`, `ReleaseTags` |
| Create | `Repository`, the environments, the turbo cache records | `Repository`, `Preview`, `Production`, `Staging`, `TurboCacheWrite`, `TurboCacheApi`, `TurboCacheTeam`, `TurboCacheReadToken`, `StagingPreviewAccountBoundary`, `StagingProductionAccountBoundary` |
| Update | the secrets and variables under the environments | the same, 13 |

The two account boundaries are new since 2026-12-06. They are the checks that staging's account is neither preview's
nor production's. An apply still needs the real staging account. With stand-ins it would write false staging
secrets into the live `staging` environment.

## 2026-12-09: apply held until staging verification; unmanaged items left outside

With the real `Inventory Import Staging` (`86180979…`) dry-run plan recorded in
[step 4 history](2026-12-05-step-4-preview-access.md) (`10 create, 13 update, 5 adopt, 0 replace, 0 delete`), Benjamin
settled the two remaining Step 3 scope and timing questions by dialog:

- **Apply timing:** keep `GitHub.stack.ts` held until Steps 5–7 of the isolated staging cutover pass verification
  ([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-github-stack-stays-held-until-staging-cutover-verified.md)).
- **Unmanaged live settings:** record both the `auth-integration` environment and the `staging` variable
  `DOCS_PUBLIC_HOSTNAME` as intentionally outside `GitHub.stack.ts` for now
  ([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-auth-integration-and-docs-public-hostname-stay-outside-github-stack.md)).

Only the held apply (after staging verification) and the workstation-to-CI Turbo cache replay remain for Step 3.
