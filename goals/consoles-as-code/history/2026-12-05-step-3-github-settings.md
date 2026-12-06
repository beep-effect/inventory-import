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

## What step 3 still needs

- The stack's state repaired so the old `kriegcloud` generations are dropped without deleting anything, then a plan
  that reads no replace, then the deploy. The repair is Benjamin's to choose (see the hand-back).
- `auth-integration` and `DOCS_PUBLIC_HOSTNAME` brought into the stack, or recorded as left out.
- The workstation-to-CI replay.
