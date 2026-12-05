---
type: History
title: "Step 16: final independent pass"
description: "The independent closure evidence for Drizzle after the final revision migration and the store SQL inventory landed."
---

# Step 16: final independent pass

I fetched main and tested `e3dda29684d7f20428542abaf7effe5beda87693`. It contains the #1169 recheck
and #1174's revision rule and TB-18 changes. The [original closing review](2026-12-05-step-16-closing-reader.md)
and [recheck](2026-12-05-step-16-closing-recheck.md) hold the other acceptance evidence.

## 1. Pins and hosted CI

Both root catalog pins remain exact `1.0.0-rc.6` in the same syncpack group. The standard and skill remain
linked from the repo's documentation. [CI run #3386](https://github.com/beep-effect/inventory-import/actions/runs/47479297861)
ran against the exact commit tested here and concluded `success`. I read all 15 job conclusions, each `success`.

## 7. Named checks and counts

I ran `bun run test HandWrittenChecks.slow.test.ts CatalogTables.slow.test.ts` in the Catalog host (eight
passed), then `bun run test:slow ActivityChecks.slow.test.ts` in the Access host (one passed).
`bun run db:make-migrations -- --check` printed `The declared tables match the snapshot and the migrated database.`

The new revision property compares the database result with `StoredItem.fields.revision` over generated
integers on both sides of 1. Revision 0 is now rejected by both the schema and `item_revision_encoded`.
I compared the old and new migration's item constraints. The new definition removes only
`item_revision_count` and adds its predicate `revision >= 1` to the derived revision check. The combined
constraint is equivalent to the two old constraints, so step 11's production audit covers it. I relied on
the previously rerun property twins for the other hand-written invariants, with no changes to their
predicates in #1174. The legacy single-field checks already held by their derived checks add no predicate.
The fresh local dev database applied all 24 migrations through `20261205040535_item_revision_derived`.
After importing the sample it held 155 items and returned **443 rules, 0 violations**.

Staging's ledger still had 23 migrations, ending at `20261205013627_confirm_plan_expiry_predicate`. A direct
count of stored revisions against the combined predicate returned zero. I also took a read-only export of
the 35 ordinary staging tables, restored it into a temporary local SQLite copy of the current main schema,
and ran `bun run beep app db violations --database <local copy>`. The command counted **443 rules, 0
violations**. The separate revision rule explains the decrease from 444 to 443. I deleted the SQL export and
the local SQLite copy. The latest migration had yet to apply to staging when I read its ledger. The audit
tested staging's data against main's predicates.

## 11. Store SQL inventory

I read the Catalog and Access host stores and their internal import helpers against TB-18 and Benjamin's
decision to list statements and sources. The four gaps from the recheck are covered: the replacement
snapshot's JSON-to-item join, the update's rowid subquery with `LIMIT -1`, the stored-list JSON source, and
the text-alternative `EXISTS` query. The older one-row sources, JSON membership subqueries and FTS searches
still match their entries. I found no hand-written statement or source left out.

## 15. Browser sample flow

I opened Items in headless Chromium against the fresh local `bun run dev` database and read **0 items**.
On Import I clicked **Use items_messy.csv**, then **Import 155, skip 45**, then **Import 155 items**.
Result showed **Imported 155**, **Not imported 45** and **Already there 0**. Items showed **155 items**.

I clicked the same sample again, selected **Already there 155** in Review, and read **Ready 0** and the
disabled **No items ready yet** button. Items still showed **155 items**. I reopened the first Result,
clicked **Take back this import**, then **Take back 155 items**. Result read **removed 155 items** and
**Taken back 155**. Items read **0 items**. I typed no field values. The screenshots are in
the review worktree's ignored `.scratch/shots/` directory.

## Goal status on main

I ran `bun run beep goals done drizzle` before publishing the final acceptance changes. The command reads
`origin/main`. Run it again after the closure PR merges.

```text
$ bun run packages/tooling/tool/cli/src/bin.main.ts -- goals done drizzle
goals/drizzle/SPEC.md has the status active on main, not done
goals/drizzle/SPEC.md:91 is an unchecked acceptance box: - [ ] Every constrained column has a named check `<table>_<column>_<rule>` or a ledgered reason (the checks law,
goals/drizzle/SPEC.md:104 is an unchecked acceptance box: - [ ] Every store of `catalog-host` and `access-host` reads through Drizzle, and writes through Drizzle where
goals/drizzle/PLAN.md:29 step 16 is doing [closing recheck](history/2026-12-05-step-16-closing-recheck.md), not done or dropped
goals/drizzle: not complete
error: script "beep" exited with code 1
```
