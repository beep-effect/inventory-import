---
type: Decision
title: "db migrate adds the missing twin of each ledger row"
date: 2026-12-03
state: answered
governs:
  - "apps/inventory/cli/src/commands/Db/Migrate.rules.ts#rehousedFolders"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones"
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 2. As built under
[the folder rows decision](2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones.md), `db migrate` added a
row under each re-housed migration's folder path beside a flat row it found, and never a flat row beside a folder
row. A migration applied under its folder only (every one of a database made fresh after the re-housing, every one of
a ledger the earlier build renamed, and the ones a ledger from before the re-housing had not reached) had no flat row,
so a checkout from before the re-housing ran it again and failed. The real wrangler showed the last: a flat ledger
through 0012, then `db migrate`, and the flat configuration listed 0013 and 0014 as not applied. He was asked by
dialog, with the recommended option first, and chose it.

- Question: "Should db migrate also add a flat row beside each of the 14 folder rows that has none?"
- Options: "Yes, both directions (Recommended)" (same single atomic statement, at most 14 extra unused rows; every
  local database then works on checkouts before and after the re-housing); "Keep as built, print a line"; "Keep as
  built".
- Answer: "Yes, both directions". The one statement is symmetric over the fourteen pairs (flat name, folder path): a
  row under either name gets its missing twin, with the applied time of the row it twins. `db migrate` runs it before
  wrangler applies anything (a ledger from before the re-housing gets its folder rows, so 0001 is not run again) and
  again after (a migration just applied under its folder gets its flat row), so a ledger at 0012 ends the run with 28
  rows. Each run is one statement, all of it or none; a half-done ledger is completed, a second run adds nothing, and
  nothing is renamed or deleted. Local data is kept. This replaces
  [the folder rows decision](2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones.md), which it extends.
- What it covers: every local ledger `db migrate` has run on, whatever it held (fresh, flat through all fourteen,
  flat behind the fourteen, half-done, folder rows only), ends naming each of the fourteen both ways, and the
  configuration from before the re-housing (all fourteen flat files) and the one after (folders) both find nothing to
  apply. What stays untrue: a ledger written by wrangler alone after the re-housing (`wrangler d1 migrations apply`
  run by hand, not through `db migrate`) has folder rows only until the next `db migrate`; and only the fourteen are
  paired, so a migration drizzle-kit writes later is named by its folder only: a checkout from before the re-housing
  has no file for it and passes over its row, and the change it made stays in the database.
- Rationale: going back to a checkout from before the re-housing works on every local database, and nobody is told to
  delete local data. The cost is at most fourteen ledger rows no configuration reads. Rejected: "Keep as built, print
  a line", "Keep as built".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 2.
- Reverse: delete the statement once no local database predates the re-housing and nobody goes back past it; the
  extra rows do no harm.
