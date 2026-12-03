---
type: Decision
title: "db migrate adds the folder rows beside the flat ones"
date: 2026-12-03
state: superseded
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-db-migrate-renames-the-local-ledgers-rows"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-03-db-migrate-adds-the-missing-twin-of-each-ledger-row"
---

Superseded the same day by
[2026-12-03-db-migrate-adds-the-missing-twin-of-each-ledger-row.md](2026-12-03-db-migrate-adds-the-missing-twin-of-each-ledger-row.md):
the statement is now symmetric, adding a flat row beside each folder row that has none as well, and `db migrate` runs
it after applying too, so both ways work for every local ledger it has run on. The case left open below is closed.

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 2. As first built,
[`db migrate` renamed the local ledger's rows](2026-12-03-db-migrate-renames-the-local-ledgers-rows.md), and a
review found the rename went one way: after it, a checkout from before the re-housing matched wrangler's ledger by
name, saw `0001_init.sql` as not applied, ran it again, failed on `table "user" already exists`, and printed the hint
to run `bun run db:reset`, which would delete the local data. wrangler passes over a ledger row that names no file.
He was asked by dialog, with the rename as built offered as "Keep the one-way rename", and chose against what was
built.

- Question: "`db migrate`'s rename of the local ledger is one-way: after it, a checkout from before step 2 re-runs
  0001 and fails, and its `db:reset` hint would delete local data. What should `db migrate` do?"
- Answer: "Add rows, both ways work". Before it applies anything, `db migrate` adds a row under each re-housed
  migration's folder path beside its row under the flat name, with the flat row's applied time, where the folder's
  row is not there yet; it renames nothing. One statement, so all of it or none is written; a half-done ledger is
  completed, and a second run adds nothing. Local data is kept. This replaces his earlier answer,
  [the rename](2026-12-03-db-migrate-renames-the-local-ledgers-rows.md).
- What it covers: both ways work for a ledger migrated through all fourteen flat files before the re-housing. The
  old configuration finds each applied under its flat name and the new one under its folder. It does not cover a
  ledger that holds folder rows only: one made fresh after the re-housing, one the earlier build renamed, and the
  migrations a ledger from before the re-housing had not reached (one behind the fourteen gets them applied under
  their folders only, so the old configuration runs them again and fails). That is open for him, with the goal's
  step 2 history.
- Rationale: going back to a checkout from before the re-housing works for a ledger that was current, and nobody is
  told to delete local data. Rejected: "Keep the one-way rename" (as built).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 2.
- Reverse: delete the statement once no local database predates the re-housing; the extra rows do no harm.
