---
type: History
title: "Step 4, the isolated staging cutover: runbook and phase 1"
description: "How legacy staging moves into Inventory Import Staging in two phases, the hosted review of the rehearsal code, and what phase 1 found and fixed."
---

# Step 4, the isolated staging cutover: runbook and phase 1

The orchestrator chose to run the cutover in two phases and to stop before activation
([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-the-isolated-staging-cutover-runs-in-two-phases.md)).
The procedure itself is [the cutover plan](../../security-audit/PLAN.md#staging-cutover) and the
[private model rehearsal](../../security-audit/history/2026-12-05-private-model-rehearsal.md). This page records
where each step stands and what is left. It records no account identifier beyond a prefix and no stored data.

## What moves (read 2026-12-09, about 19:00 UTC)

From the preview account (`29979135…`), read with the preview token:

| Kind | Name |
| --- | --- |
| Worker | `inventory-website-staging-udqx6w33wfxvivtb` |
| Worker | `inventory-modelworker-staging-4vfdodjsbvtbwil3` |
| D1 | `inventory-Database-staging-zamiw7ybyjroneae`, 4.3 MB |
| Durable Object namespaces | `Catalog.Domain` and `Usage.Domain`, both on the model Worker |

The same account also holds `political-ontology-website-staging-…` and `political-ontology-Database-staging-…`. They
belong to another project and are not touched.

The destination, Inventory Import Staging (`86180979…`), holds one D1, `inventory-staging-restore-rehearsal-20261205`
(the audit's rehearsal), and nothing else ([readback](2026-12-05-step-4-preview-access.md)).

## Limits

- Delete nothing in the legacy stage: no D1, Durable Object namespace, Worker or bucket. Quiescing changes how a Worker
  is reached, never what it stores. Removing the legacy stage is Benjamin's.
- Stop before activation. The GitHub stack's apply, which writes the staging environment's settings, and setting
  `STAGING_DEPLOY_ENABLED=true` in the protected `staging` environment are Benjamin's.
- A workstation deploy to the isolated account sets `STAGING_DEPLOY_ENABLED=true` in that one process only, as
  `docs/operations.md` describes. It writes no GitHub variable.
- One heavy local command at a time. No local test suites on DankStation: hosted CI runs the workerd tests.

## Phase 1: the hosted review and the synthetic workerd results

### The hosted review

The rehearsal code came in with [#1299](https://github.com/beep-effect/inventory-import/pull/1299) (merged
2026-12-05 at `ffc4fa57b`, head `eb36433c3`). Its one review, CodeRabbit's, left eight threads, none of them
answered. Each was checked against `main` on 2026-12-09:

| Finding | Where | Now |
| --- | --- | --- |
| The catalog lists `_cf_METADATA`, the native alarm table, so capture refuses any object with an alarm (major) | `rehearsalStorage.ts` | Already fixed on `main`: the catalog query leaves out `_cf_kv`, `__cf_kv` and `_cf_metadata` |
| The source fixture sets an alarm with no `alarm()` handler (major) | `test/fixtures/RehearsalStorageWorker.ts` | Already fixed on `main`: the fixture has a no-op `alarm()` |
| A table of 50 or more columns asks SQLite for more than its 100 result columns (minor) | `rehearsalStorage.ts` | Fixed here: the column limit is 49, so a wider table is refused, with a message saying so, before SQLite |
| A replay after expiry refuses a capture or restore whose step already finished (minor) | `rehearsalWorkflow.ts` | Fixed here: capture and restore check role, run and expiry format before the step, and no clock; the object still checks the permit's window inside the step, so no new work starts after expiry. Identify keeps its clock check |
| The envelope test checks for the label in base64url text, where it could never appear (minor) | `test/RehearsalEnvelope.test.ts` | Fixed here: the test also decodes the envelope and checks its bytes |
| The procedure does not require the same expiry on both sides, and the expiry is in the capsule's associated data (major) | the rehearsal procedure | Fixed here: both sides carry the same `REHEARSAL_RUN_ID` and `REHEARSAL_EXPIRES_AT` |
| The receipt names outcomes "created" and "excluded" (minor) | the D1 rehearsal receipt | Fixed here: it says imported and not imported, beside the original receipt's Ready 155, Needs a decision 24 and Cannot import 21 |
| Move the plan edit to a Markdown-only branch (major) | `goals/security-audit/PLAN.md` | Moot: #1299 merged |

### The synthetic workerd results

The rehearsal's workerd tests are slow tests of `@inventory/model`: `RehearsalStorage.slow.test.ts` (capture and
restore on native Durable Object storage, with an alarm, a retry and a refused mismatch),
`RehearsalCapsules.slow.test.ts` and `RehearsalEntrypoints.slow.test.ts`. CI runs them on every pull request that
reaches the model, and a merge group runs them again with `--force`. This page's pull request reaches the model, so its
hosted run is the synthetic workerd result for the reviewed commit. Its run and commit are recorded below once it
passes; phase 2 does not start before they are.

[#1498](https://github.com/beep-effect/inventory-import/pull/1498) merged as `a0b7cbcf4` on 2026-12-09; its merge group finished at 20:08 UTC.
The merge group that made that commit ran the model's slow tests with `--force`, nothing replayed
([run 48392523944](https://github.com/beep-effect/inventory-import/actions/runs/48392523944/job/148620405585),
"Slow tests of the other workspaces", task `@inventory/model-app:test:slow`, "cache bypass, force executing"):

| Test file | Tests | Result |
| --- | --- | --- |
| `RehearsalEntrypoints.slow.test.ts` | 1 | passed |
| `RehearsalStorage.slow.test.ts` | 1 | passed |
| `RehearsalCapsules.slow.test.ts` | 1 | passed |

The pull request's own run replayed those results from the shared cache, and an earlier merge group (`09315749`)
ran them forced too, also passing. The queue first dropped #1498 for one similar-code candidate with no verdict; its
verdict (related but distinct) is in `.fallow-similar-code-verdicts.json`.

### The review of the fixes

CodeRabbit did not review #1498: its review limit was reached. An independent read-only review of the three changed
model files at `a0b7cbcf4` stands in for it:

The reviewer found no defect that would corrupt or wrongly move data, and checked the three answers the change rests
on: once a step starts, signing and the object's own permit check stop an expired run; nothing else depended on 64
columns, and no snapshot wider than 49 could have been captured; the decoded-bytes assertion would catch plaintext.
It found four smaller things, answered in the pull request that adds this record:

| Finding | Answer |
| --- | --- |
| An expired restore enters its step and reads the whole capsule, up to the default retries, before signing refuses | Fixed: each step first checks the clock and stops with Cloudflare's `NonRetryableError`, with no read and no retry |
| An expired capture or restore fails late, retried, with the envelope's generic refusal | Fixed by the same check: it fails at once and says the run expired |
| `ownRun` accepted expiry text the model Worker rejects (`""`, `"1e13"`) | Fixed: it tests the model Worker's own pattern, thirteen digits |
| The wide-table refusal named no limit | Fixed: a table over 49 columns has its own refusal saying so |

The workflow entries have no workerd test of their own; the step's clock check is checked by the type-check and this
review, not by a run. `apps/model/src` declares no SQL tables of its own for the Catalog and Usage objects; the
Alchemy runtime's tables are captured too, and their width is checked when phase 2's first capture runs, not here.

## Phase 2: the final transfer (Steps 1–4 done; paused at Step 5 on Cloudflare 10208)

Each step below records what ran on 2026-12-09/10 UTC and where phase 2 paused.

1. **Inventory the source again (done).** Re-read legacy staging in `29979135…` before quiescing:
   - Website Worker `inventory-website-staging-udqx6w33wfxvivtb` (`workers.dev` enabled, bound to D1 `8ae37674…` and
     service `inventory-modelworker-staging-4vfdodjsbvtbwil3`).
   - Model Worker `inventory-modelworker-staging-4vfdodjsbvtbwil3` (active version #89 `da5c5c8c…`, `workers.dev`
     disabled, bound to D1 `8ae37674…`, `Catalog.Domain` `67a30c47…` with 1,227 objects / 1,140 stored, `Usage.Domain`
     `bfa1df1a…` with 5 objects / 4 stored). Exact match with the December 5 inventory.
2. **Quiesce (done).** Confirmed no custom domains on legacy staging and disabled `workers.dev` on
   `inventory-website-staging-udqx6w33wfxvivtb` without changing storage, bindings or classes:

   ```bash
   # Quiesce (run):
   POST /accounts/29979135…/workers/scripts/inventory-website-staging-udqx6w33wfxvivtb/subdomain
   {"enabled":false,"previews_enabled":false}

   # Rollback (if needed before activation):
   POST /accounts/29979135…/workers/scripts/inventory-website-staging-udqx6w33wfxvivtb/subdomain
   {"enabled":true,"previews_enabled":true}
   ```

   Probing `https://inventory-website-staging-udqx6w33wfxvivtb.elpresidank.workers.dev/` answered HTTP 404.
3. **D1 (done).** Recorded source time-travel bookmark `00000127-00000000-0000513c-b82d6640728c8591aad5319ee6b7b907`,
   exported legacy staging with `bun run beep infra export --stage staging --legacy-staging` to
   `~/inventory-dumps/staging-legacy-2026-12-09T233445Z.sql` (5,158 rows across 35 app tables, 16 oversized rows),
   and restored schema, triggers, indexes, migration ledger and all rows into `inventory-Database-staging-zamiw7ybyjroneae`
   (`4373ed9c…`) in `Inventory Import Staging` (`86180979…`). Parity verified:
   - Source time-travel bookmark unchanged before and after restore.
   - 37/37 logical tables (including `__alchemy_migrations` and `itemSearch`) and 5,654/5,654 rows matched byte-for-byte
     by SHA-256 content hash.
   - 16/16 oversized rows (11 `importChunk`, 5 `confirmPlanPiece`) reassembled and hash-verified.
   - 24/24 applied migrations matched; 0 foreign-key violations.
4. **Models (done, with 1 approved empty-stub exception).** Deployed the capture overlay on legacy
   `inventory-modelworker-staging-4vfdodjsbvtbwil3` (keeping its native chunks intact and verifying `DB` `8ae37674…`,
   `Catalog.Domain` `67a30c47…` and `Usage.Domain` `bfa1df1a…` unchanged), deployed the two operator Workflows and the
   inert destination `inventory-modelworker-staging-4vfdodjsbvtbwil3` in `Inventory Import Staging` (`86180979…`),
   identified objects via `identify` and the `DomainDirectory` tree, captured, verified ciphertext SHA-256 across the
   buffer copy, and restored every stored object:
   - `Usage.Domain`: 5/5 (100%) resolved; **4/4** stored objects transferred and readback-verified (0 failures, 0 held
     native alarms). Destination namespace `2481ed01…` lists 4/4 stored.
   - `Catalog.Domain`: 1,226/1,227 resolved (**1,140/1,140** stored objects transferred and readback-verified, 0
     failures, 0 held native alarms, plus 86/87 empty `ItemRowsProjectionV2Run/~relay` stubs). Destination namespace
     `f76f6fbc…` lists 1,139 stored so far as Cloudflare's eventually-consistent object listing index finishes catching
     up. One empty (`hasStoredData: false`) Catalog stub remained unnamed (0 KV entries, 0 SQL rows, 0 alarms); Benjamin
     approved recording it as a documented exception
     ([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-staging-account-uses-workers-paid-and-approves-empty-stub-exception.md)).
   - Independently reviewed and approved all three observed Alchemy runtime SQLite schema digests:
     `377a0f672f66…` (empty schema), `4ac424691408…` (Alchemy DO alarm runtime), and `d1eb0df0f5b5…` (Alchemy DO
     workflow + alarm runtime).
   - Rolled legacy `inventory-modelworker-staging-4vfdodjsbvtbwil3` back to version #89 (`da5c5c8c…`) and deleted only
     the temporary rehearsal operator Workers, Workflows and capsule D1 buffers. Nothing in the legacy stage was deleted.
5. **Adopt (paused on Cloudflare 10208).** Registered `inventory-import-staging.workers.dev`, bootstrapped
   `alchemy-state-store` in `86180979…`, registered the restored `Database` (`4373ed9c…`) and `ModelWorker`
   (`4be8373d…`, `Catalog.Domain` `f76f6fbc…`, `Usage.Domain` `2481ed01…`) in `alchemy-state-store`, and passed
   `bun run beep infra plan-check --require-existing-data` (`[Database] update`, `[ModelWorker] update`).
   - `Database` (`4373ed9c…`) updated cleanly in place (`noop` on re-plan), along with `SignInSecret` and the four
     non-cron workflows (`AlchemyDomainMigration`, `Catalog.DomainBackfill`, `Usage.DomainBackfill`,
     `Usernames.DomainBackfill`).
   - `ConfirmPlanSweep` (scheduled Workflow, cron `0 * * * *`) failed with HTTP 403, code `10208`:
     `workflows.api.error.workflow.cron_requires_paid_plan`. Benjamin upgraded `Inventory Import Staging` (`86180979…`)
     to Workers Paid and confirmed it showed Active
     ([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-staging-account-uses-workers-paid-and-approves-empty-stub-exception.md)).
   - Under the orchestrator's delegated bounded-retry decision
     ([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-bounded-retry-for-staging-workflows-cron-entitlement.md)),
     one bounded retry ran after 3 minutes:
     - **UTC:** `2026-12-10T00:37:00.378Z`
     - **Endpoint:** `PUT /accounts/86180979…/workflows/inventory-confirmplansweep-staging-odzixagulfczah4y`
     - **HTTP status:** `403`, **`cf-ray`:** `a6782db58dcc8569-MSP`
     - **Body:** `{"success":false,"messages":[],"errors":[{"code":10208,"message":"workflows.api.error.workflow.cron_requires_paid_plan"}],"result":null}`
   - More than three hours later, Benjamin authorized one additional propagation check and directed staying paused for
     Cloudflare support if `10208` persisted
     ([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-retry-step-5-once-then-pause-for-cloudflare-support.md)).
     Both the Alchemy deploy (`2026-12-10T03:56:51Z`) and a direct witness call returned the same `10208` refusal:
     - **UTC:** `2026-12-10T03:57:23.483Z`
     - **Endpoint:** `PUT /accounts/86180979…/workflows/inventory-confirmplansweep-staging-odzixagulfczah4y`
     - **HTTP status:** `403`, **`cf-ray`:** `a679533e1c288569-MSP`
     - **Body:** `{"success":false,"messages":[],"errors":[{"code":10208,"message":"workflows.api.error.workflow.cron_requires_paid_plan"}],"result":null}`
   - Deploy attempts remain paused here pending Cloudflare support. Restored `Database` (`4373ed9c…`) and
     `ModelWorker` (`4be8373d…`) remain intact in `86180979…`; `Website` is not deployed yet.
6. **Deploy** (not started — waits on Cloudflare `10208` resolution): run the full isolated stage deploy with
   `--retain-protected-resource Database=Cloudflare.D1Database --retain-protected-resource ModelWorker=Cloudflare.Worker`.
7. **Verify** (not started): sign-in with the staging test account, tenant isolation between the two test organizations,
   and existing imports on the isolated stage.
8. **Stop** (held): the GitHub stack's apply and `STAGING_DEPLOY_ENABLED` remain held for Benjamin.

Legacy staging in `29979135…` remains intact and quiesced (404 on `workers.dev`); re-enabling `workers.dev` on
`inventory-website-staging-udqx6w33wfxvivtb` restores it immediately if needed before activation. If legacy
`workers.dev` is re-enabled for any period before activation, quiesce legacy again and re-run D1 and model
reconciliation against the current legacy state before resuming Steps 5–7.
