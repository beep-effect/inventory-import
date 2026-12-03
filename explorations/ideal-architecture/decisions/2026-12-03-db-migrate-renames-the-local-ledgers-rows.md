---
type: Decision
title: "db migrate renames the local ledger's fourteen rows"
date: 2026-12-03
state: superseded
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones"
---

Superseded the same day by
[2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones.md](2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones.md):
the rename went one way, so `db migrate` adds a row under each folder beside each flat row instead. That was itself superseded by [2026-12-03-db-migrate-adds-the-missing-twin-of-each-ledger-row.md](2026-12-03-db-migrate-adds-the-missing-twin-of-each-ledger-row.md): each row gets its missing twin either way, so both ways work for every local ledger.

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). wrangler's local ledger is keyed by file name. After the re-housing it would see 14 new names, run 0001 again and fail on `create table "user"`. Deployed stages and the `bun run dev` database are on Alchemy's ledger, which matches by hash: an explorer applied the 14 flat files and then the re-housed folders with the installed `@alchemy.run/sql`, and nothing ran again. He was asked by dialog, with the recommended option
first, and chose it.

- Question: what happens to a developer's local plain-Vite database when the migrations are re-housed?
- Answer: "db migrate renames the rows (Recommended)". Once, before it applies anything, `db migrate` renames the 14 known `d1_migrations` rows from their flat names to the new folder paths, from a fixed list. Local data is kept. This replaces the one `db:reset` that [the re-housing decision](2026-12-03-the-fourteen-migrations-are-rehoused-byte-for-byte.md) first named.
- Rationale: nobody loses local data or has to do anything. Rejected: "announce one db:reset".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: delete the rename once no local database predates the re-housing.
