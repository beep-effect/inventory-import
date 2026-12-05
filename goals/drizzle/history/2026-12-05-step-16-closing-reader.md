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
| 2 | Slow test passed | `MigrationsRehoused.slow.test.ts` applied both historical flat ledgers with the installed Alchemy SQL migrator and checked the hashes and surviving fixture rows. See the browser run below for the real sample. |
| 3 | Proved | `bun run beep laws boundaries` passed across 43 workspaces. `Boundaries.test.ts` passed 42 tests including the cross-context refusal and layer restrictions. I counted 34 tracked `*.table.ts` files and read the single `sqliteTable` export and SQL name in each. |
| 4 | Proved | `CatalogTables.slow.test.ts` compared the migrated table inventory, including the named `modelCall` exception, and the declared checks against what SQLite installed. The Catalog run (`bun run test CatalogTables TableRowParity` from its host) passed 34 tests across three files. |
| 5 | Proved | `bun run db:make-migrations -- --check` printed `The declared tables match the snapshot and the migrated database.` The app check depends on `db:check` in `turbo.json`, and CI runs the package tier. |
| 6 | Proved | Catalog's `TableRowParity.test.ts` passed in the Catalog run. Access's `AccessTables.slow.test.ts` passed in the 24-test Access slow run, including encoded row parity. |
| 7 | Failed | The named-check law passed on the declarations. `MigrationCommands.slow.test.ts` passed both the missing-column-check and the misnamed-check refusals. I traced the derived checks through `encodedRules` in the three helpers. The auth and item property suites passed. I found no property test for `importBatch_takeBackId_together` or `activity_reference_trace`. The migrated-table tests compare the stored declarations, including the activity check name, without testing accepted and refused inputs against the corresponding schema invariant. The required count on an export from staging after the step 12 and 15 migrations is outstanding. |
| 8 | Slow test passed | `MigrationCommands.slow.test.ts` refuses an added `PRAGMA foreign_keys = OFF`. `ItemSearch.slow.test.ts` passed against a fresh migration chain, checking all four triggers and search. See the browser run below. |
| 9 | Automated checks passed | Both AuthSchema suites and `QueryPlans.slow.test.ts` passed. The model Worker's `SignInDrizzle.slow.test.ts` passed. Both Worker configurations use Drizzle and enable joins. `bun run --cwd apps/inventory build` passed. I searched the emitted site Worker JS and sourcemap source lists. Kysely appears in the minimal adapter's error and comment. No Kysely source module appears in the maps. See the browser run below. |
| 10 | Proved | The D1 Drizzle slow run passed 26 tests across two files. `Drizzle.slow.test.ts` exercises commit and rollback of a mixed batch, and checks the named `D1CheckRefused` defect on both statement paths. The fast run passed 66 tests. |
| 11 | Proved | I read both script maps and the entries in `docs/commands.md`. The root forwards migrate and make-migrations, and the app exposes both and Studio. |
| 12 | See browser run | `bun run --cwd apps/inventory db:studio` opened the Alchemy development database at `http://127.0.0.1:4983`. |
| 13 | Boundary tests passed | The 42-test `Boundaries.test.ts` run covers the forbidden dependency in the non-host layers. |

For the app slow checks I ran `bun run test:slow MigrationsRehoused ItemSearch AuthSchema QueryPlans MigrationCommands ItemChecks AuthChecks --maxWorkers 2` in `apps/inventory`. Seven files and 21 tests passed. The brief points to a fast MigrationCommands file. The two named refusal cases live in the slow suite on this commit. The app fast AuthSchema and Parity run passed nine tests across two files.
