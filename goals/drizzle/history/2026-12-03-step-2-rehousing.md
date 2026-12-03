---
type: History
title: "Step 2: the fourteen migrations re-housed into folders"
description: What step 2 of goals/drizzle built on 2026-12-03 (the fourteen migrations moved byte for byte into drizzle-kit's folders, every reader of the flat folder moved with them, db migrate's rename of the local ledger, the slow tests on Alchemy's ledger and on wrangler's, the dump's ledger filter), what was checked and what was not.
from: goals/drizzle
---

# Step 2, 2026-12-03

## What was built

- **The move.** Each of the fourteen files of `apps/inventory/migrations` moved with `git mv`, unchanged, into
  `<14 digits>_<old name>/migration.sql`. The fourteen digits are the UTC time of the commit that first added the
  file (`git log --diff-filter=A --follow`), so the folders sort in the old order and before any migration
  drizzle-kit will write: `20261118191225_0001_init` to `20261201022556_0014_import_batch_rows`. The decisions fix
  the shape (`<timestamp>_<old name>`), not the digits; this rule for them is this step's.
- **The readers of the flat folder**, all in the same commit:
  - `@beep/d1/D1Test` reads the folder as Alchemy's `detectLayout` does: one migration a `<14 digits>_<name>`
    folder holding `migration.sql` when there is one such folder, otherwise one a `.sql` file (the driver's own
    fixtures and `apps/model`'s stay flat).
  - The app CLI's `auth schema` applies each `migrations/<14 digits>_<name>/migration.sql` in name order; a loose
    `.sql` file or another folder is not a migration, as for Alchemy. Its "save as the next" line names the folder.
  - `wrangler.jsonc` sets `migrations_pattern: "migrations/*/migration.sql"`; wrangler's ledger names each by its
    path under `migrations/`.
  - `db migrate` first runs one statement through wrangler that renames the fourteen known `d1_migrations` rows from
    their flat names to their folders' paths (`RETURNING name`), from a fixed list in `Migrate.rules.ts`. A database
    with no ledger yet answers "no such table: d1_migrations", read as nothing to rename; any other refusal stops the
    command before anything is applied. A second run renames nothing. Written in the existing `effect/cli` command.
  - `appliedCount` counted every ✅ wrangler printed, and wrangler prints its table again after each migration, so a
    fresh database read "applied 105 migration(s)" (it did before this step too). It counts each name once now.
  - The stack (`packages/infra/src/Inventory.stack.ts`) still names the folder; Alchemy reads the layout. Unchanged.
  - The database dump (`beep infra database dump`) leaves `__alchemy_migrations` out as it does `d1_migrations`.
  - Paths that named `migrations/0001_init.sql` now name its folder: `docs/auth.md`, `docs/architecture.md`,
    `docs/patterns.md`, `README.md`, the commands page (from `CommandsPage.data.ts`), `.claude/agents/backend.md`
    (a new migration is a new folder), `docs/standards/tables.md` (TB-13's check, TB-14's pattern), a comment of
    `Tenancy.slow.test.ts`, and the two tooling tests that pass a migration's path to the check selectors.
- **The tests.**
  - `apps/inventory/test/stack/MigrationsRehoused.slow.test.ts`, with the installed `@alchemy.run/sql`
    (`applyMigrations`, `readMigrationRecords`) and `@alchemy.run/cloudflare`'s `makeD1MigrationExecutor` over a
    fresh D1 in workerd. It checks each folder's hash against the flat file's (the fourteen hashes are written in
    the test), then from each starting point: the flat folder as `v0.7.0` held it (0001 to 0008, production) and as
    the commit before held it (0001 to 0014, staging), then the folders. Every applied row keeps its id, hash and
    time under its folder's name, the rest are applied once, a row the database held is kept, and a second run
    changes nothing. Both starting points are built from the folders' own files, which is exact because the hashes
    match; `git show v0.7.0:apps/inventory/migrations/…` gave the same eight hashes by hand.
    `@alchemy.run/sql` is a new dev dependency of the app (the vendored `449ba5c` build `@alchemy.run/cloudflare`
    already installs; `bun.lock` gains one line).
  - `apps/inventory/cli/test/MigrateLedger.slow.test.ts` runs `db migrate` with the real wrangler on a database
    folder of its own: on a fresh database (14 applied, the ledger names the folders), on a database wrangler made
    from the flat files with the configuration as it was (14 rows renamed with their ids, nothing applied, a row of
    `verification` kept), and a second run of each (nothing renamed or applied). The app's vitest `slow` project
    now includes `cli/test/**/*.slow.test.ts`.
  - Fast tests: the rename's statement, its reading of wrangler's answer, the order of runs, a refused rename, the
    fixed list against the folders on disk; `auth schema` on folders, a loose file ignored; `D1Test` on a folder
    of folders with a stray `.sql` file; the dump's filter on `__alchemy_migrations`.

## What was checked

- `sha256sum` of the fourteen files before the move and of the fourteen `migration.sql` after: identical, in order.
  Git records each as a 100 % rename.
- The tests above pass, and the slow tests of the app, `access-host` and `catalog-host` that build a database from
  the folders (`AuthSchema`, `QueryPlans`, `Tenancy`, `ItemChecks`, `AccessD1`, `Confirm`), `@beep/d1`'s, and the
  stack test.

## What was not checked

- **No deployed stage was touched.** That production's and staging's ledgers carry over rests on the slow test
  running the same Alchemy code on a local D1, and on the hashes matching.
- **A developer's own plain-Vite database** was not migrated; the slow test builds one the same way wrangler did.
- **`bun run dev`'s own database** (Alchemy local) was not started against the folders by hand. The stack slow test
  (`test/stack/Stack.slow.test.ts`), which deploys the app's stack on Alchemy's local providers from the folders and
  imports through it, passed (7 of 7, 179 s).
- **Going back is not covered.** A review reproduced it with the installed wrangler 4.170.0: once `db migrate` has
  renamed a local plain-Vite ledger, a checkout from before the re-housing (main before this merges, or a branch
  not rebased onto it) matches wrangler's ledger by name only, sees `0001_init.sql` as not applied, fails on
  `table "user" already exists`, and its `db migrate` prints the hint to run `bun run db:reset`, which would delete
  the local data. The remedy is to return to a commit after the re-housing. Written into TB-13; making the rename
  two-way (a folder row added beside each flat one) would change the answered decision and is Benjamin's.
- **A database whose ledger already has a folder's name beside its flat one** (no command makes one) would fail the
  rename on `name`'s unique key; not built, not tested.
- `packages/catalog/host/src/HeldItems.adapter.ts` names `0011_item_rows.sql` in a comment; left, as a host file
  other goals are changing.
