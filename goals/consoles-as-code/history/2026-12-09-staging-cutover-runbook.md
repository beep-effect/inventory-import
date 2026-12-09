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
| A table of 50 or more columns asks SQLite for more than its 100 result columns (minor) | `rehearsalStorage.ts` | Fixed here: the column limit is 49, so a wider table is refused by name before SQLite |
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

## Phase 2: the final transfer (not started)

Each step names what is still to be settled before it runs.

1. **Inventory the source again** right before the rollout: the model Worker's active version, its bindings and the
   two namespace IDs. Any change from the table above stops the run.
2. **Quiesce.** Stop new traffic to both legacy Workers by turning off their workers.dev addresses, with no change to
   their storage, bindings or classes. Nothing exists for this yet; the commands are written and recorded here first.
   Then wait for pending work to drain: no native alarm due and no in-progress import chunk being written.
3. **D1.** Take a time-travel bookmark, export with `bun run beep infra export --stage staging --legacy-staging`, and
   restore into a new isolated database. Compare tables, rows, the migration ledger, large rows and the Acceptance
   import as the rehearsal did.
4. **Models.** Deploy the capture overlay on the legacy model Worker (the procedure's maintenance build, keeping its
   classes, namespaces and bindings), and the two operator Workers and the inert destination. Then identify, capture,
   copy ciphertext and restore every object of both namespaces, and reconcile the two inventories. A missing name or an
   object the capture refuses is a failure, never a skip.
5. **Adopt.** Register the restored database and model Worker as `Database` and `ModelWorker` in the isolated Alchemy
   state, with automatic deployment held.
6. **Deploy** the isolated stage from the workstation with the retention flags
   (`--retain-protected-resource Database=Cloudflare.D1Database --retain-protected-resource ModelWorker=Cloudflare.Worker`).
7. **Verify** sign-in with the staging test account, tenant isolation between the two test organizations, and the
   existing imports, on the isolated stage.
8. **Stop.** Report to the orchestrator, who asks Benjamin for the GitHub stack's apply and the activation flag.

If a check fails before activation, the legacy stage is intact: turn its workers.dev addresses back on.
