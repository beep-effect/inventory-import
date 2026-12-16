---
type: History
title: Step 7 on isolated staging
description: Fresh checkout and hosted checks for the first main candidate after staging activation.
---

# Step 7 on isolated staging

This rerun follows the [December 5 rating](2026-12-05-step-7-independent-rerating.md), which left release confidence open.

## Fresh checkout

I fetched main and checked out `ed47fc9d468499cd6f2b4ee72561e64d37d1437d` detached in a fresh
clone with its own Git objects and local database. The [quick start](../../../README.md#run-it) worked.
With Bun 1.4.4 and Node 22.23.4, `bun install --frozen-lockfile` installed 1,192 packages. Bun blocked
two postinstall scripts. Neither needed enabling. I put Node 24.22.2 on PATH for Portless as the
[local guide](../../../docs/local-development.md) directs. `bun run dev` applied 42 migrations, added
14 alternate ledger names and prepared the test accounts. Alchemy reported “Done: 11 succeeded”.
The workstation already trusted the local CA.

At the printed HTTPS origin, `inventory-quick-1oqu60a.localhost:2443`, the browser opened as Dana
Whitfield, Admin of Example Works (test). I used both sample buttons on Import and compared the screens
with the files in [the samples directory](../../../apps/inventory/public/samples/).

| File | Rows read | Values fixed automatically | Needs a decision | Cannot import | Ready | Action |
| --- | --- | --- | --- | --- | --- | --- |
| items_messy.csv | 200 | 20 | 24 | 21 | 155 | Import 155, skip 45 |
| items_clean.csv | 25 | No count displayed | 0 | No tab displayed | 25 | Import 25 items |

Both reviews agreed with the README. I left the local drafts unconfirmed and verified a clean checkout.

## Hosted checks

In [main CI](https://github.com/beep-effect/inventory-import/actions/runs/49638622421),
the [fold comparison](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879644648)
passed 13 cases. The [two-reviewer journey](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879645229)
reported “Row 135 was changed by Marcus Oyelaran and stays” and passed on both screens after reload.
All 54 CheckProfile tests passed in the [CLI job](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879645136).
The [root laws](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152879644765)
checked 3,413 documents and proved all 18 patches needed by omitting each in turn. The
[decision on real re-pins](../decisions/2026-12-04-count-the-real-re-pins.md) still applies.

## Automatic deployment and browser run

Main CI finished with 23 successful jobs including the [aggregate](https://github.com/beep-effect/inventory-import/actions/runs/49638622421/job/152890273915)
and six skips. Hosted CI supplied the full gate under the compute-relief directive. I did not run a
separate local `bun run check:full`. The [automatic staging job](https://github.com/beep-effect/inventory-import/actions/runs/49642319042/job/152892285820)
had the same full SHA. Deploy staging updated ModelWorker and Website and reported five successes at
20:42:20 UTC. It remained the latest workflow-run deployment through the inventory comparison.

I used Chromium on the isolated workers.dev site as Acceptance Admin in Acceptance (test). I read inventory
independently through the member model's [ItemsPage](../../../packages/catalog/domain/src/Item/ItemsPage.query.ts)
over HTTP, with empty search and filters, 50 items per page. I checked total and distinct IDs against the
assembled records. All times below are UTC on December 15.

- **Prior run.** Activity showed three imports taken back and only the [December 5 import](2026-12-05-step-7-after-wait-and-explain.md)
  still in force, `73e71670-4eef-4894-8b96-ab6dc07fe97d`. All 155 records were revision 1 from that minute.
  Its browser take-back returned 200 at 20:45:19. Inventory drained to zero. Reload showed Taken back 155.
- **Baseline.** At 20:45:35 the independent read returned zero items, so every sample SKU was absent.
  The served sample and checkout shared SHA-256 `b00a9ea40c80cd4cf078a2e8f89c927ae267edda4e0686d6cd0092dbefa1965e`.
  I pressed Use items_messy.csv, Import 155, skip 45 and Import 155 items without changing the draft.
- **Confirm.** One commit POST for `13fcf817-aa3c-47a3-9cfa-f2dd91c8289b` returned 200 at 20:46:34.
  Result showed Imported 155, Not imported 45, Already there 0 and All 200. It reported 20 fixes in 17 rows.
- **Reconciliation.** At 20:46:49 four pages held 155 distinct IDs. I parsed the CSV by record number,
  retaining the gap at blank row 123. The commit response covered each of the 200 source rows once.
  All SKU and name pairs agreed after trimming the surrounding spaces on rows 48, 183 and 190.
  The 45 NotImported rows each had reasons, 24 Decision and 21 Cannot. The multiset of stored SKU and
  name pairs matched both the 155 Created outcomes and the source with those 45 rows excluded.
- **Take back.** Initially disabled while checking, Take back this import was enabled by 20:46:49.
  I pressed it once, then Take back 155 items once. The only take-back POST for this import returned
  200 at 20:47:16. Independent reads counted 155, then 99, then zero at 20:47:25. The complete records
  sorted by ID matched the empty baseline byte for byte, with zero missing, extra or changed records.
- **Display discrepancy.** The heading and history said 155 removed, but the open Result still showed
  Taken back 0 and Imported 155 after inventory had reached zero. Reload showed Taken back 155,
  Not imported 45, Imported 0, Already there 0 and All 200. A repeat inventory read at 20:47:44 still
  returned zero. No retry or direct data repair was needed.
