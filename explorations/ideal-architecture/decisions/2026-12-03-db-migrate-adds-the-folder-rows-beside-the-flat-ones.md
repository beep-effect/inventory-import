---
type: Decision
title: "db migrate adds the folder rows beside the flat ones"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 2. As first built,
[`db migrate` renamed the local ledger's rows](2026-12-03-db-migrate-renames-the-local-ledgers-rows.md), and a
review found the rename went one way: after it, a checkout from before the re-housing matched wrangler's ledger by
name, saw `0001_init.sql` as not applied, ran it again, failed on `table "user" already exists`, and printed the hint
to run `bun run db:reset`, which would delete the local data. wrangler passes over a ledger row that names no file.
He was asked by dialog, and chose against the recommendation, which was to keep the rename as built.

- Question: what should `db migrate` do with a local ledger made before the re-housing?
- Answer: "Add rows, both ways work". Before it applies anything, `db migrate` adds a row under each re-housed
  migration's folder path beside its row under the flat name, with the flat row's applied time, where the folder's
  row is not there yet; it renames nothing. One statement, so all of it or none is written; a half-done ledger is
  completed, and a second run adds nothing. The old configuration finds each applied under its flat name and the new
  one under its folder. Local data is kept. This replaces his earlier answer,
  [the rename](2026-12-03-db-migrate-renames-the-local-ledgers-rows.md).
- Rationale: going back to a checkout from before the re-housing works too, and nobody is told to delete local data.
  Rejected: "keep the one-way rename" (as built).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 2.
- Reverse: delete the statement once no local database predates the re-housing; the extra rows do no harm.
