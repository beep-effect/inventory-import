---
type: History
title: "Step 16: closing recheck"
description: "The independent rerun of the four remaining checks after the closing reader's findings."
---

# Step 16: closing recheck

I fetched main and started from `1ac8f308351587a2460d3eab3a649bd6d8a99418`. It contains the merges of #1160
(`c0acee4cb`), #1161 (`bde4b2ac8`) and #1162 (`86f420883`). The earlier results are in the
[first closing review](2026-12-05-step-16-closing-reader.md).

## 1. Pins and hosted CI

[CI run #3303](https://github.com/beep-effect/inventory-import/actions/runs/47475028950) ran on the merge queue's exact
commit that became the tested main revision. I read the run and every job through GitHub. The run concluded
`success` and all 15 jobs concluded `success`. This supplies the CI evidence for line 1 alongside the pins and
standard inspection in the first review.

## 7. Named checks and violation counts

I ran `bun run test HandWrittenChecks.slow.test.ts` in `packages/catalog/host` and
`bun run test:slow ActivityChecks.slow.test.ts` in `packages/access/host`. The first passed three properties and
the second passed one. The properties exercise paired import batch fields, the three groups of fields in
`importBatchRow`, the inactive-and-discontinued item rule, and the activity trace reference. I read the existing auth
and item properties named in TB-8, which cover auth's structural predicates, item SKU and SKU key, and the cost in
both item and replacement rows.

I could not verify a property twin for `item_revision_count`. It checks `revision >= 1`, while the adjacent
`item_revision_encoded` checks only SQLite storage type. Using the shipped predicates, I ran
`sqlite3 :memory: "WITH candidate(revision) AS (VALUES(0)) SELECT revision, typeof(revision)='integer', revision>=1 FROM candidate;"`
and read `0|1|0`. A Bun probe using `S.is(StoredItem.fields.revision)(0)` returned `true`. The property suites
named in TB-8 do not vary the stored item revision across that bound. This line stays open.

For my staging audit I confirmed 23 entries in `__alchemy_migrations`. The ledger held
`20261205011241_import_checks`, `20261205011753_rest_checks` and
`20261205013627_confirm_plan_expiry_predicate`. The expiry predicate was the latest entry. I exported 35 ordinary
staging tables, restored them locally and ran `bun run beep app db violations --database <local copy>`.
The result was `444 rules, 0 violations`. I deleted the SQL export and SQLite copy afterward.

## 11. Store SQL inventory

I compared the access and catalog adapters and the internal import stores to TB-18 and
[Benjamin's decision](../../../explorations/ideal-architecture/decisions/2026-12-05-the-raw-sql-list-names-statements-and-sources.md).
The new rows account for the guarded `(SELECT 1)` sources, the actor-bearing source, the bound JSON lists, the
JSON membership subqueries, and the FTS queries. I found these additional statements or sources:

| Location | SQL left out of TB-18 |
| --- | --- |
| [ItemStore](https://github.com/beep-effect/inventory-import/blob/3e87f32934008e2b5bc887b69a4171f87afd814b/packages/catalog/host/src/ItemStore.adapter.ts#L438) | `EXISTS (SELECT 1 FROM json_each(?) WHERE …)` for text alternatives. The bound JSON source is listed, but the hand-written SELECT with its predicate is distinct from the membership and FTS statements the table names. |
| [importLists](https://github.com/beep-effect/inventory-import/blob/3e87f32934008e2b5bc887b69a4171f87afd814b/packages/catalog/host/src/internal/importLists.ts#L61) | `json_each(importWriteList.piece)` joins to the stored list column. The table describes JSON sources bound as a single parameter. |
| [importConfirm](https://github.com/beep-effect/inventory-import/blob/3e87f32934008e2b5bc887b69a4171f87afd814b/packages/catalog/host/src/internal/importConfirm.ts#L317) and [replacement source](https://github.com/beep-effect/inventory-import/blob/3e87f32934008e2b5bc887b69a4171f87afd814b/packages/catalog/host/src/internal/importConfirm.ts#L341) | A raw JSON-to-item `CROSS JOIN` supplies the replacement snapshot. A separate hand-written `SELECT found.rowid … CROSS JOIN … LIMIT -1` supplies the update. The source comment says the limit keeps the subquery whole. TB-18's JSON list entry covers the parameter only. |

This line stays open. The omitted forms are in the store SQL, so reproducing the inventory comparison requires no
row edits.

## 15. Sample, duplicate review and take-back

I opened the brand-new local `bun run dev` database in headless Chromium. Items read **0 items** and **No items
yet. Import a file to create them.** I used the app's sample button, so I typed no field values or file paths.

1. On Import I clicked **Use items_messy.csv**. Review offered **Import 155, skip 45**. I clicked it, then
   **Import 155 items** in Confirm. Result showed **Imported 155**, **Not imported 45** and **Already there 0**.
   **View items** opened Items with **155 items**.
2. I opened Import and clicked **Use items_messy.csv** again. I selected **Already there 155** in Review. Review
   showed **Ready 0**, **Needs a decision 24**, and **Cannot import 21**. The button read **No items ready yet**
   and was disabled. Items still read **155 items**. This is the duplicate result required by the revised line.
3. I returned to the first import's Result, clicked **Take back this import**, and read **This removes the 155
   items that items_messy.csv created.** I clicked **Take back 155 items**. Result said **removed 155 items**
   and **Taken back 155**. Items returned to **0 items**.

Line 15 is proved. Screenshots are in the review worktree's ignored `.scratch/shots/`.

## Goal status on main

I ran `bun run beep goals done drizzle` after editing the acceptance list. It reads `origin/main`, so it still
saw line 15 open before this recheck merges.

```text
$ bun run packages/tooling/tool/cli/src/bin.main.ts -- goals done drizzle
goals/drizzle/SPEC.md has the status active on main, not done
goals/drizzle/SPEC.md:91 is an unchecked acceptance box: - [ ] Every constrained column has a named check `<table>_<column>_<rule>` or a ledgered reason (the checks law,
goals/drizzle/SPEC.md:104 is an unchecked acceptance box: - [ ] Every store of `catalog-host` and `access-host` reads through Drizzle, and writes through Drizzle where
goals/drizzle/SPEC.md:110 is an unchecked acceptance box: - [ ] The messy sample through Confirm on a fresh database stores 155 items; a second import of it adds nothing,
goals/drizzle/PLAN.md:29 step 16 is doing [closing reader](history/2026-12-05-step-16-closing-reader.md), not done or dropped
goals/drizzle: not complete
error: script "beep" exited with code 1
```
