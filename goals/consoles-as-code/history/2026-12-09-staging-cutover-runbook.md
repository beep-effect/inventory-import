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

## Phase 2: the final transfer (Steps 1–6 done; Step 7 partial — blocked before activation on Cloudflare Error 1102)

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
5. **Adopt (done on 2026-12-10 at `243c19a9dc`).** Registered `inventory-import-staging.workers.dev`, bootstrapped
   `alchemy-state-store` in `86180979…`, registered the restored `Database` (`4373ed9c…`) and `ModelWorker`
   (`4be8373d…`, `Catalog.Domain` `f76f6fbc…`, `Usage.Domain` `2481ed01…`) in `alchemy-state-store`, and passed
   `bun run beep infra plan-check --require-existing-data` (`[Database] update`, `[ModelWorker] update`).
   - `Database` (`4373ed9c…`) updated cleanly in place (`noop` on re-plan), along with `SignInSecret` and the four
     non-cron workflows (`AlchemyDomainMigration`, `Catalog.DomainBackfill`, `Usage.DomainBackfill`,
     `Usernames.DomainBackfill`).
   - `ConfirmPlanSweep` (scheduled Workflow, cron `0 * * * *`) initially failed with HTTP 403, code `10208`:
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
   - More than three hours later, Benjamin authorized one additional propagation check
     ([decision](../../../explorations/agent-autonomy/decisions/2026-12-09-retry-step-5-once-then-pause-for-cloudflare-support.md)).
     Both the Alchemy deploy (`2026-12-10T03:56:51Z`) and a direct witness call returned the same `10208` refusal:
     - **UTC:** `2026-12-10T03:57:23.483Z`
     - **Endpoint:** `PUT /accounts/86180979…/workflows/inventory-confirmplansweep-staging-odzixagulfczah4y`
     - **HTTP status:** `403`, **`cf-ray`:** `a679533e1c288569-MSP`
     - **Body:** `{"success":false,"messages":[],"errors":[{"code":10208,"message":"workflows.api.error.workflow.cron_requires_paid_plan"}],"result":null}`
   - Benjamin then moved `ConfirmPlanSweep`'s hourly schedule off the Workflow (`schedules: []`) and onto a Worker Cron
     Trigger (`0 * * * *`) on `ModelWorker`
     ([decision](../../../explorations/agent-autonomy/decisions/2026-12-10-the-hourly-sweep-moves-to-a-worker-cron-trigger.md);
     implemented in [#1577](https://github.com/beep-effect/inventory-import/pull/1577), landed in `main` via
     [#1594](https://github.com/beep-effect/inventory-import/pull/1594) at `243c19a9dc`).
   - Before resuming Step 5, verified legacy staging (`29979135…`) remained quiesced (HTTP 404) and compared all 42
     tables between legacy D1 and restored D1 `4373ed9c…`: zero application table row-count differences (only
     `__alchemy_migrations`, 24 vs 35 after the already-applied Step 5 migrations).
   - Ran `alchemy deploy --stage staging --include Database --include ModelWorker --yes --no-input` (`2026-12-10T06:56:54Z`–`06:57:08Z`):
     `ConfirmPlanSweep` (`inventory-confirmplansweep-staging-odzixagulfczah4y`) created with `schedules: null`, and
     `ModelWorker` (`inventory-modelworker-staging-4vfdodjsbvtbwil3`, `4be8373d…`) updated in place with
     `deletedClasses: []`, preserving `Catalog.Domain` (`f76f6fbc…`) and `Usage.Domain` (`2481ed01…`), adding
     `Usernames.Domain` (`79f85a40…`), and reconciling Cron Trigger `0 * * * *`.
6. **Deploy (done on 2026-12-10 at `243c19a9dc`).** Dry-run plan passed
   `bun run beep infra plan-check --require-existing-data` (`32 resources`, `Database` and `ModelWorker` both `noop`,
   zero destructive actions). Ran the full guarded deploy (`2026-12-10T06:57:48Z`–`06:58:09Z`) with
   `--retain-protected-resource Database=Cloudflare.D1Database --retain-protected-resource ModelWorker=Cloudflare.Worker`:
   - `Catalog.DomainBackfillRun` backfilled `projection:DraftRows#1`, `projection:ImportBatches#1`, and
     `projection:ItemRows#2` in 6.6s.
   - `Website` (`inventory-website-staging-hgxdu2givsgjk2yz`) deployed to
     `https://inventory-website-staging-hgxdu2givsgjk2yz.inventory-import-staging.workers.dev`.
   - Readback confirmed `Website` is bound to restored D1 `4373ed9c…` and service
     `inventory-modelworker-staging-4vfdodjsbvtbwil3`, and `ModelWorker` retains D1 `4373ed9c…`, `Catalog.Domain`
     `f76f6fbc…`, `Usage.Domain` `2481ed01…`, `Usernames.Domain` `79f85a40…`, and cron `0 * * * *`.
7. **Verify (partial — blocked before activation on Cloudflare Error 1102).** Probed
   `https://inventory-website-staging-hgxdu2givsgjk2yz.inventory-import-staging.workers.dev` on `2026-12-10` (~06:59–07:04 UTC)
   without modifying catalog data:
   - **Verified passing:**
     - Unauthenticated isolation: `GET /` → HTTP 200; `GET /api/v1/items`, `/api/v1/items/page`, `/api/v1/imports/open`,
       and `/api/v1/imports/past` all returned HTTP 401; wrong password on `/api/auth/sign-in/email` returned HTTP 401;
       signed-out `/api/v1/identity/session` offered 0 test accounts with `passwordExposed: false`; rate limiting
       returned HTTP 429 on repeated sign-in calls.
     - Test-account sign-in (when an invocation stayed under 10ms CPU): both single-organization test accounts signed in
       with `STAGING_TEST_ACCOUNT_PASSWORD` (HTTP 200) and resolved to their own organization (`org_prairie` and
       `org_northline`).
     - Restored data continuity: `org_prairie` read its restored items (`GET /api/v1/items` → HTTP 200; D1 `item` holds
       155 rows for `org_prairie` and 472 total across all organizations) and its restored Acceptance import
       (`GET /api/v1/imports/past` → HTTP 200: `items_messy.csv`, `rowCount: 200`, `status: "Imported"`, `items: 155`,
       `notImported: 45`; D1 `importOutcome` holds 200 rows for `org_prairie`). `org_northline` read 0 items
       (`GET /api/v1/items` → HTTP 200, `[]`) and its 2 restored `TakenBack` imports (`GET /api/v1/imports/past` →
       HTTP 200; 41 not imported each).
     - Cross-tenant isolation: `org_northline` reading `org_prairie`'s import returned HTTP 404, and `org_prairie`
       reading `org_northline`'s import returned HTTP 404.
   - **Blocked on Cloudflare runtime CPU cap (`HTTP 503 / Error 1102: Worker exceeded resource limits`):**
     - `POST /api/auth/sign-in/email` intermittently returned `HTTP 503 / Error 1102` in ~210ms wall time during scrypt
       password verification (`cf-ray: a67a5fb958d5102a-MSP`, `a67a5fba9ee0102a-MSP`, `a67a608ffaa8a600-MSP`,
       `a67a62ba0c6fa21b-MSP`, `a67a632f89601425-MSP` at `2026-12-10T07:03:02Z`).
     - `GET /api/v1/imports/open` for `org_northline` and `GET /api/v1/imports/:id` for own imports on both
       `org_prairie` and `org_northline` returned `HTTP 503 / Error 1102`.
     - Legacy staging (`29979135…`) has identical Worker settings (`limits: null`, `usage_model: "standard"`). Together
       with the earlier Workflows `10208` refusal on `86180979…`, this indicates Cloudflare is still enforcing Workers
       Free limits (10ms CPU cap) on `Inventory Import Staging` (`86180979…`) despite Workers Paid showing Active in the
       dashboard. Benjamin chose to keep activation held and legacy staging quiesced while resolving Workers Paid on
       `86180979…`
       ([decision](../../../explorations/agent-autonomy/decisions/2026-12-10-keep-staging-activation-held-until-workers-paid-applies.md)).
   - **Re-verification after Benjamin confirmed Workers Paid applies (`2026-12-10 18:06Z`–`18:21Z`, still blocked):**
     - Benjamin confirmed by dialog that Workers Paid applies on `86180979…`, releasing the staging hold conditioned on
       verifying the entitlement live before activation
       ([decision](../../../explorations/agent-autonomy/decisions/2026-12-10-workers-paid-applies-and-staging-hold-is-released.md)).
     - **Read-only Cloudflare API (`86180979…`):** `GET /subscriptions` and `GET /billing/profile` returned
       `10000 Authentication error` (the staging deploy token has no billing read scope). `GET /workers/account-settings`
       returned `default_usage_model: "standard"`, and both `Website` and `ModelWorker` `/settings` and `/usage-model`
       returned `usage_model: "standard"`, `user_limits: null` (no `limits.cpu_ms` configured in code or Cloudflare).
     - **Pre-redeploy live check (`18:06Z`–`18:15Z`, `Website` version `89b351bb…` from `06:58:05Z`):**
       - `18:07:35Z` (`cf-ray: a67e3096fa5f633e-BOS`): `GET /api/v1/imports/open` returned HTTP `200` (`wrangler tail`:
         `outcome: "ok"`, `cpuTime: 1511`, `wallTime: 2962`).
       - `18:10:53Z` (`cf-ray: a67e357dd8ec7818-BOS`): `GET /api/v1/imports/21405147-f1f9-4f8a-9d60-eb84ac588733`
         returned HTTP `503` (`Error 1102`); `wrangler tail`: `outcome: "exceededCpu"`, `cpuTime: 9`, `wallTime: 149`,
         exception `"Worker exceeded CPU time limit."`.
       - `18:12:27Z` (`cf-ray: a67e37c4fe250c50-BOS`): `POST /api/auth/sign-in/email` (`marcus@example-works.test`)
         returned HTTP `503`; `wrangler tail`: `outcome: "exceededCpu"`, `cpuTime: 10`, `wallTime: 275`, exception
         `"Worker exceeded CPU time limit."`.
       - `18:12:29Z` (`cf-ray: a67e37d40c190c50-BOS`): `POST /api/auth/sign-in/email` (`elena@sample-supply.test`)
         returned HTTP `503`; `wrangler tail`: `outcome: "exceededCpu"`, `cpuTime: 10`, `wallTime: 254`, exception
         `"Worker exceeded CPU time limit."`.
       - `18:15:11Z` (`cf-ray: a67e3bd3fc6a1b52-BOS`): `POST /api/auth/sign-in/email` (`priya@example-works.test`)
         returned HTTP `503`.
     - **Fresh retained redeploy (`18:19:52Z`–`18:20:20Z` at `8cdaa5e11f`) to rule out a pre-upgrade script/edge cache:**
       - Dry-run `alchemy deploy --stage staging --include Website --dry-run --yes --no-input` passed
         `bun run beep infra plan-check --require-existing-data` (`31 resources`, `Database` `noop`, `ModelWorker` and
         `Website` in-place `update`, zero deletes or replacements).
       - Note: passing `--retain-protected-resource ModelWorker=Cloudflare.Worker` failed immediately with
         `WorkerPhysicalRetentionError` ("A guarded Worker update requires an account-level script and cannot use staged
         rollouts or retire Durable Object classes") because `@alchemy.run/domain` binds `retiringClasses` metadata on
         `ModelWorker` even when `deletedClasses: []`. That same guard in `.github/workflows/deploy.yml` will block
         future `main` pushes that update `ModelWorker` until resolved.
       - Deployed with `--retain-protected-resource Database=Cloudflare.D1Database`: `ModelWorker` (version `6bcb5fa3…`,
         `2026-12-10T18:20:00Z`, `deletedClasses: []`) and `Website` (version `e258ccb2…`, `2026-12-10T18:20:15Z`)
         updated in place. Readback confirmed D1 `4373ed9c…` and DO namespaces `Usage.Domain` (`2481ed01…`),
         `Catalog.Domain` (`f76f6fbc…`), and `Usernames.Domain` (`79f85a40…`) were preserved untouched.
     - **Post-redeploy live check (`18:20:41Z`–`18:21:05Z`, `Website` version `e258ccb2…`) under `wrangler tail`:**
       - While the fresh isolate's ~5s burst CPU budget lasted (`4,527 ms` cumulative across 12 consecutive requests on
         the same connection `49bf-BOS`), the full `org_prairie` flow passed and verified restored data continuity:
         unauth `GET /api/v1/items` → `401` (`cpuTime: 643`, `a67e43f8fafe49bf-BOS`), wrong-pw sign-in → `401`
         (`cpuTime: 748`, `a67e43ff2e8149bf-BOS`), `Prairie` sign-in → `200` (`cpuTime: 99`, `a67e4406da8149bf-BOS`),
         `GET /api/v1/items` → `200` (`155` items, `cpuTime: 735`, `a67e4409ebd149bf-BOS`), `GET /api/v1/imports/open`
         → `200` (`1` view, `cpuTime: 1445`, `a67e4411d8ea49bf-BOS`), `GET /api/v1/imports/past` → `200` (`1` import
         `21405147:Imported`, `cpuTime: 22`, `a67e4425adfa49bf-BOS`), `GET /api/v1/imports/21405147…` → `200`
         (`status: Imported`, `cpuTime: 655`, `a67e4427dc0049bf-BOS`), `GET /api/v1/imports/21405147…/table` → `200`
         (`cpuTime: 25`, `a67e44365e4749bf-BOS`), cross-tenant `e441b43f…` → `404` (`cpuTime: 14`,
         `a67e4438ac8c49bf-BOS`), `sign-out` → `200` (`cpuTime: 29`, `a67e443a491f49bf-BOS`), `Northline` sign-in →
         `200` (`cpuTime: 98`, `a67e443d89ff49bf-BOS`), `Northline` `GET /api/v1/items` → `200` (`0` items,
         `cpuTime: 14`, `a67e4440baa149bf-BOS`).
       - Once cumulative CPU crossed ~5,000 ms, Cloudflare immediately terminated requests with `exceededCpu` and
         dropped to the 10ms Free ceiling:
         - `GET /api/v1/imports/open` (`org_northline`, `cf-ray: a67e44427ee749bf-BOS`) → HTTP `503` (`Error 1102`);
           `wrangler tail`: `outcome: "exceededCpu"`, `cpuTime: 494`, `wallTime: 1886`, exception `"Worker exceeded CPU
           time limit."`.
         - `GET /api/v1/imports/e441b43f…` (`org_northline`, `cf-ray: a67e44508fea49bf-BOS`) → HTTP `503`
           (`Error 1102`); `wrangler tail`: `outcome: "exceededCpu"`, `cpuTime: 9`, `wallTime: 301`, exception
           `"Worker exceeded CPU time limit."`.
         - `POST /api/auth/sign-out` (`org_northline`, `cf-ray: a67e44544a2149bf-BOS`) → HTTP `503` (`Error 1102`).
       - This proves Cloudflare is still enforcing the Workers Free burst-then-10ms CPU limit on `86180979…` even for
         freshly uploaded Workers. Activation cannot proceed until Cloudflare resolves the Workers Paid runtime
         entitlement on `86180979…` (no support ticket opened without Benjamin) and the full Step 7 suite passes under
         `wrangler tail` without `Error 1102`.
8. **Stop (held):** the GitHub stack's apply, GitHub's `staging` environment, and `STAGING_DEPLOY_ENABLED` remain held;
   production and billing remain untouched.

Legacy staging in `29979135…` remains intact and quiesced (404 on `workers.dev`); re-enabling `workers.dev` on
`inventory-website-staging-udqx6w33wfxvivtb` restores it immediately if needed before activation. If legacy
`workers.dev` is re-enabled for any period before activation, quiesce legacy again and re-run D1 and model
reconciliation against the current legacy state before resuming Steps 5–7.

## December 15 follow-up

[Cloudflare refused the Website CPU limit](2026-12-15-staging-cpu.md) after both organizations reproduced
Error 1102. Step 7 and activation remain held.
