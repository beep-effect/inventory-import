---
type: History
title: "Step 16: independent Drizzle review"
description: "The closing reader's production coverage comparison, local acceptance checks and remaining evidence."
---

# Step 16: independent Drizzle review

I fetched origin and started at `45fdc8db4`. The log contains the three required merges: #1146 at
`0e8c49ed6`, #1147 at `fdd354147` and #1148 at `43fd1e549`.

## Production coverage

I read [step 11](2026-12-04-step-11-production.md) and its [444-rule count](../../../explorations/ideal-architecture/research/2026-12-03-local-violations.md).
In a detached checkout of the counting commit `4a4a57bad`, I loaded `accessViolationRules()` and
`catalogViolationRules()` and serialized their 444 proposed SQL predicates. I compared each shipped
`CONSTRAINT ... CHECK` by name and SQL tokens, normalizing whitespace and table qualifiers on column names.

| Migration | Shipped checks | Missing from step 11 | Predicate differences |
| --- | ---: | ---: | ---: |
| `20261205011241_import_checks` | 244 | 0 | 0 |
| `20261205011753_rest_checks` | 35 | 0 | 0 |
| `20261205013627_confirm_plan_expiry_predicate` | 0 | 0 | 0 |

The last migration drops and recreates the partial `confirmPlanExpiry` index with `WHERE kept = 0`.
The uncovered check list is empty. This comparison needs no new production export.

## Acceptance review

The numbers below follow the acceptance list in [SPEC](../SPEC.md).

| # | Result | Evidence |
| --- | --- | --- |
| 1 | Pins and standard verified | Both root catalog pins are exact `1.0.0-rc.6` and share a syncpack group. The config-sync check passed. I read the table standard, its index entry and the Drizzle skill. The repo MCP configuration has no Drizzle server. |
| 2 | Proved | `MigrationsRehoused.slow.test.ts` applied both historical flat ledgers with the installed Alchemy SQL migrator and checked the hashes and surviving fixture rows. See the browser run below for the real sample. |
| 3 | Proved | `bun run beep laws boundaries` passed across 43 workspaces. `Boundaries.test.ts` passed 42 tests including the cross-context refusal and layer restrictions. I counted 34 tracked `*.table.ts` files and read the single `sqliteTable` export and SQL name in each. |
| 4 | Proved | `CatalogTables.slow.test.ts` compared the migrated table inventory, including the named `modelCall` exception, and the declared checks against what SQLite installed. The Catalog run (`bun run test CatalogTables TableRowParity` from its host) passed 34 tests across three files. |
| 5 | Proved | `bun run db:make-migrations -- --check` printed `The declared tables match the snapshot and the migrated database.` The app check depends on `db:check` in `turbo.json`, and CI runs the package tier. |
| 6 | Proved | Catalog's `TableRowParity.test.ts` passed in the Catalog run. Access's `AccessTables.slow.test.ts` passed in the 24-test Access slow run, including encoded row parity. |
| 7 | Failed | The named-check law passed on the declarations. `MigrationCommands.slow.test.ts` passed both the missing-column-check and the misnamed-check refusals. I traced the derived checks through `encodedRules` in the three helpers. The auth and item property suites passed. I found no property test for `importBatch_takeBackId_together` or `activity_reference_trace`. The migrated-table tests compare the stored declarations, including the activity check name, without testing accepted and refused inputs against the corresponding schema invariant. The required count on an export from staging after the step 12 and 15 migrations is outstanding. |
| 8 | Proved | `MigrationCommands.slow.test.ts` refuses an added `PRAGMA foreign_keys = OFF`. `ItemSearch.slow.test.ts` passed against a fresh migration chain, checking all four triggers and search. See the browser run below. |
| 9 | Proved | Both AuthSchema suites and `QueryPlans.slow.test.ts` passed. The model Worker's `SignInDrizzle.slow.test.ts` passed. Both Worker configurations use Drizzle and enable joins. `bun run --cwd apps/inventory build` passed. I searched the emitted site Worker JS and sourcemap source lists. Kysely appears in the minimal adapter's error and comment. No Kysely source module appears in the maps. See the browser run below. |
| 10 | Proved | The D1 Drizzle slow run passed 26 tests across two files. `Drizzle.slow.test.ts` exercises commit and rollback of a mixed batch, and checks the named `D1CheckRefused` defect on both statement paths. The fast run passed 66 tests. |
| 11 | Failed | TB-18 omits hand-written SELECT statements used inside the stores. See the store review below. |
| 12 | Proved | I read both script maps and the entries in `docs/commands.md`. The root forwards migrate and make-migrations, and the app exposes both and Studio. |
| 13 | Proved on screen | `bun run --cwd apps/inventory db:studio` opened the Alchemy development database at `http://127.0.0.1:4983`. |
| 14 | Proved | The 42-test `Boundaries.test.ts` run covers the forbidden dependency in the non-host layers. |
| 15 | Failed | The first import and post-take-back import each wrote 155. A third upload showed 155 already there and no enabled Confirm action. Duplicate Result was not seen on screen. |

For the app slow checks I ran `bun run test:slow MigrationsRehoused ItemSearch AuthSchema QueryPlans MigrationCommands ItemChecks AuthChecks --maxWorkers 2` in `apps/inventory`. Seven files and 21 tests passed. The brief points to a fast MigrationCommands file. The two named refusal cases live in the slow suite on this commit. The app fast AuthSchema and Parity run passed nine tests across two files.

## Historical migration on screen

I checked out `1c6797e6b`, the parent of the re-housing commit `86bcd8e51`, in a nested review checkout and ran
`bun run db:reset`. I opened its local Vite app, clicked **Use items_messy.csv**, opened Match, and returned to
Review. Review read 200 rows and showed **Import 155, skip 45**. Confirm read **Import 155 items?**. I clicked
**Import 155 items** and read **Imported 155**, **Not imported 45** and **Already there 0**. **View items** opened
Items with **155 items**.

I stopped Vite, switched that same checkout to `45fdc8db4`, installed its locked dependencies and ran
`bun run db:migrate`. The command recorded 14 migration aliases and applied nine new migrations. The Vite
predev rerun read `Local database: up to date.` The same database still showed **155 items** on Items and held 155
rows in each of `item` and `itemRow` by a read-only SQLite count. Acceptance 2 is proved.

## Sign-up and sign-in on screen

I used the fresh Vite database created by the root dev pre-migration command and started the app's Vite target on
port 5197 with the local invitation setting `SIGN_UP=step16-reader@example.test`. I signed out of the seeded
account, clicked **Create an account**, and read **For an email that has been invited. You will be the admin of a
new organization.** I typed **Step Sixteen**, **step16-reader@example.test**, a generated local test password,
and **Step Sixteen Inventory** into the four fields. **Create account** opened the app with **Step Sixteen
Inventory, Admin**. I clicked **Sign out** and read **Sign in**. I entered the same email and password and clicked
**Sign in**. The organization menu again showed **Step Sixteen Inventory, Admin**. Acceptance 9 is proved.

## Stores

Acceptance 11 fails. The access and catalog adapters use Drizzle queries and the statement
bridge. TB-18 lists the FTS table and triggers, but it has no entries for the hand-written SELECT statements
embedded in the store builders. For example, compare **What stays hand-written SQL** with these sites:

- [ItemStore](https://github.com/beep-effect/inventory-import/blob/b63e0427b1a73a45e096516f950f24c4b9aa86ea/packages/catalog/host/src/ItemStore.adapter.ts#L408) embeds `SELECT 1 FROM itemSearch …`
  in a select expression.
- [ImportBatchStore](../../../packages/catalog/host/src/ImportBatchStore.adapter.ts#L538) uses a hand-written
  `(SELECT 1)` source in a write.
- [importLists](https://github.com/beep-effect/inventory-import/blob/b63e0427b1a73a45e096516f950f24c4b9aa86ea/packages/catalog/host/src/internal/importLists.ts#L547) uses a hand-written
  `(SELECT … AS actor)` source in a write.

The reasons for several fragments are in [step 14's inventory](2026-12-04-step-14-catalog-stores.md#what-stays-raw-so-far).
The acceptance line names TB-18 as the required location.

## Root dev browser run

The first root `bun run dev` started at `http://localhost:1337`. Chromium displayed **Could not open the app**.
`GET /api/v1/identity/session` returned HTTP 500. The Worker logged `This promise was created by a request that
has since ended, so it can never settle` with the `handle_cross_request_promise_resolution` flag. I restarted the
same local stack after its optimizers had run. The second start loaded the seeded admin and the empty Upload page.

On the retry I clicked **Use items_messy.csv**. The app opened Review automatically. I opened Match and read
**items_messy.csv · 15 of 15 fields matched**. Review read **200 rows read**, **20 values fixed for you** and
**Ready 155**. I clicked **Import 155, skip 45**, read **Import 155 items?**, and clicked **Import 155 items**.
Result showed **Imported 155**, **Not imported 45**, and **Already there 0**. **View items** opened Items with
**155 items**. After typing **Aluminum** in **Search items**, I read **12 of 155 items, best matches first**, with
**Aluminum Coil**, SKU **CJH-7015**, in the table. Acceptance 8 is proved.

`bun run beep app db violations --database <absolute SQLite path>` counted 444 rules and zero violations on the
imported local Vite database. The Alchemy dev database also returned 444 rules and zero violations after its first import.

In Studio I connected the browser to `127.0.0.1:4983` and opened **item**. Chromium's loopback permission
blocked the first attempt, so I retried in a separate headless profile with `LocalNetworkAccessChecks` disabled
for that process. After the import, **Refresh rows** showed **155** and the **Aluminum Washer M6** and
**Aluminum Spring** rows. I made no edits in Studio. Acceptance 13's Studio observation is proved.

Screenshots are in the review worktree's ignored `.scratch/shots/` directory.

## Take-back and repeat import

I reopened the first Result and clicked **Take back this import**. The dialog said it would remove the 155
items created by the file. I clicked **Take back 155 items**. Result showed **removed 155 items** and **Taken
back 155**. Items showed **0 items** and **No items yet. Import a file to create them.**

I returned to Import and clicked **Use items_messy.csv** again. Review showed **Import 155, skip 45**. I clicked
it and then **Import 155 items**. Result showed **Imported 155**, **Already there 0** and **Not imported 45**.

I chose the same sample a third time. Review showed **Already there 155**, **Ready 0**, **Needs a decision 24**
and **Cannot import 21**. The primary action was disabled and read **No items ready yet**. The Result tab was
disabled. I opened **Already there 155** and then Items, which still showed **155 items**. The duplicate import
Result specified in the brief was not seen on screen. The stored-row duplicate count was visible in Review.

## Goal status on main

I ran `bun run beep goals done drizzle` before the review PR was opened. It exited 1. The command reads
`origin/main`, so the output refers to the checkboxes and plan state before this review.

```text
$ bun run packages/tooling/tool/cli/src/bin.main.ts -- goals done drizzle
goals/drizzle/SPEC.md has the status active on main, not done
goals/drizzle/SPEC.md:82 is an unchecked acceptance box: - [ ] `apps/inventory/migrations` holds one folder a migration. A slow test in the app applies the flat folder at
goals/drizzle/SPEC.md:85 is an unchecked acceptance box: - [ ] `table` is a kind in the registry; every `*.table.ts` holds one table exported under its SQL name; a host
goals/drizzle/SPEC.md:88 is an unchecked acceptance box: - [ ] Every ordinary stored table is declared. The undeclared usage table `modelCall` is accounted for pending its disposition.
goals/drizzle/SPEC.md:91 is an unchecked acceptance box: - [ ] Every constrained column has a named check `<table>_<column>_<rule>` or a ledgered reason (the checks law,
goals/drizzle/SPEC.md:95 is an unchecked acceptance box: - [ ] No migration contains `PRAGMA foreign_keys` (law), and after migrating a fresh database the three search
goals/drizzle/SPEC.md:97 is an unchecked acceptance box: - [ ] Better Auth runs on `@better-auth/drizzle-adapter` on both Workers; Kysely is gone from the site Worker's
goals/drizzle/SPEC.md:104 is an unchecked acceptance box: - [ ] Every store of `catalog-host` and `access-host` reads through Drizzle, and writes through Drizzle where
goals/drizzle/SPEC.md:110 is an unchecked acceptance box: - [ ] The messy sample through Confirm on a fresh database stores 155 items, a take-back removes them, and a second
goals/drizzle/PLAN.md:29 step 16 is todo, not done or dropped
goals/drizzle: not complete
error: script "beep" exited with code 1
```
