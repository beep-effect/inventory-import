---
type: History
title: "Step 2: the fourteen migrations re-housed into folders"
description: What step 2 of goals/drizzle built on 2026-12-03 (the fourteen migrations moved byte for byte into drizzle-kit's folders, every reader of the flat folder moved with them, db migrate's folder rows in the local ledger, added beside the flat ones, the slow tests on Alchemy's ledger and on wrangler's, the dump's ledger filter), what was checked and what was not.
from: goals/drizzle
---

# Step 2, 2026-12-03

## What was built

- **The move.** Each of the fourteen files of `apps/inventory/migrations` moved with `git mv`, unchanged, into
  `<14 digits>_<old name>/migration.sql`. The fourteen digits are the UTC time of the commit that first added the
  file (`git log --diff-filter=A --follow`), so the folders sort in the old order and before any migration
  drizzle-kit will write: `20261118191225_0001_init` to `20261201022556_0014_import_batch_rows`. The decisions fix
  the shape (`<timestamp>_<old name>`); Benjamin chose these digits by dialog after the build
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-03-the-rehoused-folders-carry-each-files-first-commit-time.md)).
- **The readers of the flat folder**, all in the same commit:
  - `@beep/d1/D1Test` reads the folder as Alchemy's `detectLayout` does: one migration a `<14 digits>_<name>`
    folder holding `migration.sql` when there is one such folder, otherwise one a `.sql` file (the driver's own
    fixtures and `apps/model`'s stay flat).
  - The app CLI's `auth schema` applies each `migrations/<14 digits>_<name>/migration.sql` in name order; a loose
    `.sql` file or another folder is not a migration, as for Alchemy. Its "save as the next" line names the folder.
  - `wrangler.jsonc` sets `migrations_pattern: "migrations/*/migration.sql"`; wrangler's ledger names each by its
    path under `migrations/`.
  - `db migrate` first runs one statement through wrangler (`ledgerFolderRows`, from a fixed list in
    `Migrate.rules.ts`) that adds a `d1_migrations` row under each re-housed migration's folder path beside its row
    under the flat name, with that row's `applied_at`, where the folder's row is not there yet (`INSERT … SELECT`
    over a `VALUES` pair list, `RETURNING name`). It renames nothing, so for a ledger migrated through all fourteen
    flat files the configuration from before the re-housing still finds each applied. A database with no ledger yet answers "no such table: d1_migrations", read
    as nothing to add; any other refusal stops the command before anything is applied. A half-done ledger is
    completed, and a second run adds nothing. Written in the existing `effect/cli` command. As first built it
    renamed the rows instead; see "Revised" below.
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
    folder of its own: on a fresh database (14 applied, the ledger names the folders); on a database wrangler made
    from the flat files with the configuration as it was (the 14 flat rows unchanged, 14 folder rows added with their
    applied times, nothing applied, a row of `verification` kept, and then `wrangler d1 migrations list` with the old
    configuration and with the new one both saying "No migrations to apply"); on that database with five folder rows
    already (nine added, both configurations see nothing to apply); on one the earlier build's rename left (nothing
    added or applied); on a flat ledger behind the fourteen, made with only 0001 to 0012 (twelve folder rows added,
    0013 and 0014 applied under their folders only, and the old configuration with all fourteen flat files then
    lists those two as not applied: the open case below, pinned); and a second run of each (nothing added or applied). The app's vitest `slow` project
    now includes `cli/test/**/*.slow.test.ts`.
  - Fast tests: the folder rows' statement, its reading of wrangler's answer, the order of runs, a refused statement, the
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
- **Going back works only for a ledger migrated through all fourteen flat files before the re-housing.** A
  migration applied under its folder only has no flat row, so a checkout from before the re-housing runs it again:
  every migration of a database made fresh after the re-housing or renamed by the earlier build, and the ones a
  ledger from before the re-housing had not reached. A review probed the last with the real wrangler: a flat ledger
  through 0012, then `db migrate`, then the flat configuration with all fourteen files listed 0013 and 0014 as not
  applied, and its `migrations apply` failed on `duplicate column name: generation`. The slow test now pins that
  case. The statement adds folder rows beside flat ones, as decided, and never flat rows beside folder ones; adding
  a flat row beside each of the fourteen folder rows that has none would close all three cases. That is Benjamin's.
- **The old configuration seeing nothing after `db migrate`** was read with `wrangler d1 migrations list`, not by
  checking out a commit from before the re-housing and running its `db migrate`.
- `packages/catalog/host/src/HeldItems.adapter.ts` names `0011_item_rows.sql` in a comment; left, as a host file
  other goals are changing.

## Revised, 2026-12-03

Benjamin answered two questions by dialog after the first build.

- **The folders' digits**: the UTC time each file was first committed, as built (recommended). Nothing rebuilt
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-03-the-rehoused-folders-carry-each-files-first-commit-time.md)).
- **The local ledger**: the first build's rename went one way. Once `db migrate` had renamed a local plain-Vite
  ledger, a checkout from before the re-housing (main before this merges, or a branch not rebased onto it) matched
  wrangler's ledger by name, saw `0001_init.sql` as not applied, failed on `table "user" already exists`, and its
  `db migrate` printed the hint to run `bun run db:reset`, which would delete the local data. He was asked "`db migrate`'s rename of the local ledger is one-way: after it, a
  checkout from before step 2 re-runs 0001 and fails, and its `db:reset` hint would delete local data. What should
  `db migrate` do?", with the rename as built offered as "Keep the one-way rename", and chose "Add rows, both ways
  work", against what was built
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones.md),
  superseding [the rename](../../../explorations/ideal-architecture/decisions/2026-12-03-db-migrate-renames-the-local-ledgers-rows.md)).
  `ledgerRename` became `ledgerFolderRows`, `renamedRows` and `renamedSentence` became `addedRows` and
  `addedSentence`, the command's description names the folder rows, TB-13's one-way paragraph is gone, and the
  slow test gained the half-done and renamed cases and the check that both configurations see nothing to apply.
  The plan's step 2 row still says "renames the 14 local ledger rows first": the plan changes only in its status
  cells, so this note is where the change is said.
