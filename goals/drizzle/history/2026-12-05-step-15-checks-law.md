---
type: History
title: "Step 15: the checks law"
description: "Every column of every declared table has a named check after it, checked where the declarations load; the ledger was empty from the start."
---

# Step 15, from 2026-12-05: the checks law

Step 12's four families left every declared table with a named check on every column. This step makes that a law.

- **Where it runs:** in the migrations command's reading of the declarations (`Migrations.service.ts`, `tables`), so
  `db make-migrations` and `db make-migrations --check` both refuse a declaration that breaks it. That is where the
  `PRAGMA foreign_keys` refusal is, and CI runs the check in its package tier. A law in the repository's CLI would
  read the source; this one reads each table as drizzle builds it, derived checks included.
- **What it refuses:**
  - a check not named `<table>_<column>_<rule>` after a column of its table;
  - a column with no check named after it.
  Each message says what to write. `MigrationCommands.slow.test.ts` drives both refusals with a probe table.
- **The ledger:** the derived checks cover every column of the 34 declared tables, and every check is named after a
  column of its table (counted from the declarations as drizzle builds them, with a throwaway evaluation never
  committed). The ledger SPEC allows was therefore empty from the start, so none was made.
- **The triggers:** `ItemSearch.slow.test.ts` now reads every trigger a migrated database holds: the three search
  triggers and `confirmPlanGeneration`, which the rest family's rebuild makes again.
- **The standard:** TB-7 and TB-14 in `docs/standards/tables.md` now name their checks instead of the reviewer.
- **Not checked here:** no suite, type-check or law ran locally, under the compute rule. Hosted CI runs the migration
  check and the slow tests.
