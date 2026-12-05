---
type: History
title: "Step 16: what the closing reader needs"
description: "For the reader who closes goals/drizzle without having built it: each acceptance line still open, the evidence already written, the command or test that proves it again, what must be seen on screen, and what only Benjamin can give."
---

# Step 16: what the closing reader needs

You close goals/drizzle. You did not build it, so take nothing below as proven: each line names where the builder
says it was done and how you prove it yourself. Tick a line of [SPEC.md](../SPEC.md) "Acceptance" only after your
own run, and write what you ran and what you read in a new `history/` file for step 16. The goal is complete only
when `bun run beep goals done drizzle` prints `goals/drizzle: complete`.

Start from `main` once #1146, #1147 and #1148 have merged (steps 12 and 15). Until then the tables of the import
family carry no named checks on `main`, and the checks law is not in `db make-migrations --check`.

## The lines already ticked

Five lines are ticked. Re-read each against the code once; the commands are the ones in the line itself
(`bun run check`, `bun run db:make-migrations -- --check`, the parity tests, the Drizzle bridge's slow test, Studio
on screen).

## The lines still open

### 1. The re-housed migrations

- Evidence: [step 2](2026-12-03-step-2-rehousing.md).
- Prove it: `apps/inventory/test/server/MigrationsRehoused.slow.test.ts` (the flat folder at `v0.7.0` and at the
  commit before the re-housing, then the folders, with the installed `@alchemy.run/sql`; no migration runs twice).
- By hand: check out the commit before the re-housing, `bun run db:reset`, import the sample through Confirm, return
  to `main`, run `bun run db:migrate`, and see the items still listed on Items.

### 2. The table kind and the boundary

- Evidence: [step 3](2026-12-03-step-3-kind.md).
- Prove it: `bun run beep laws boundaries` passes, and `packages/tooling/tool/cli/test/Boundaries.test.ts` holds
  the refusal of a host importing anything of another context but its `.table.ts`. Count the `*.table.ts` files and
  check that each holds one table exported under its SQL name.

### 3. Every table declared; `modelCall` accounted for

- Evidence: [step 7](2026-12-03-step-7-catalog.md) and [step 8](2026-12-03-step-8-baseline.md).
- Prove it: `packages/catalog/host/test/CatalogTables.slow.test.ts` lists every table in a migrated database and
  fails on one it does not know; `modelCall` is named there as undeclared. Its removal is the Alchemy uptake's move
  7, not this goal's.

### 4. The checks law and zero violations

- Evidence: [step 5](2026-12-03-step-5-checks.md), [step 10](2026-12-03-step-10-violations.md),
  [step 11](2026-12-04-step-11-production.md), [step 12](2026-12-04-step-12-checks.md) and
  [step 15](2026-12-05-step-15-checks-law.md).
- Prove it:
  - The law: `bun run db:make-migrations -- --check` names a column without a check, and a check not named
    `<table>_<column>_<rule>`. `apps/inventory/cli/test/MigrationCommands.test.ts` holds both refusals. The ledger
    was never needed: the law passed on every declared table when it landed.
  - Derived and hand-written: each derived check comes from `encodedRules` through `catalogChecks`,
    `activityChecks` or the auth tables' helper; each hand-written one has a property test as its twin
    (`docs/standards/tables.md`, TB-7 and TB-14).
  - The counts: `bun run beep app db violations` on a fresh local database after an import, and on staging's export,
    each prints zero.
- Production: step 11 counted production's rows against every check proposed then, from the one export Benjamin
  approved. Steps 12 and 15 shipped checks on the import tables; read step 11's list of checks against
  `apps/inventory/migrations/20261205011241_import_checks` and `20261205011753_rest_checks`. A shipped check that
  list does not cover needs a new production export, and a new export is Benjamin's to approve: ask him through the
  orchestrator before the release that carries it.

### 5. No `PRAGMA foreign_keys`, and search after a fresh migrate

- Prove it: `db make-migrations --check` refuses `PRAGMA foreign_keys` in any migration
  (`apps/inventory/cli/src/commands/Db/Migrations.service.ts`). `apps/inventory/test/server/ItemSearch.slow.test.ts`
  migrates a fresh database, finds the three `item_search` triggers and `confirmPlanGeneration` and no other, and
  finds an imported item by search.
- On screen: after the sample's import (line 8), type part of an item's name in the Items search and read it in the
  results.

### 6. Better Auth on Drizzle

- Evidence: [step 9](2026-12-03-step-9-auth.md).
- Prove it:
  - `apps/inventory/test/server/AuthSchema.slow.test.ts` and `apps/inventory/cli/test/AuthSchema.test.ts`
    (`diffSchema` empty);
  - `apps/inventory/test/server/QueryPlans.slow.test.ts` (the session lookup and the earliest-membership lookup each
    use an index);
  - the site Worker's built bundle holds no Kysely: build, then search the output for `kysely`.
- On screen, on a fresh database (`bun run db:reset`, or `.alchemy/state` and `.alchemy/local` removed for
  `bun run dev`): sign up by an invitation, sign out, then sign in.

### 7. Every store through Drizzle

- Evidence: [step 13](2026-12-03-step-13-access-stores.md) and [step 14](2026-12-04-step-14-catalog-stores.md).
- Prove it: read each store of `packages/catalog/host/src` and `packages/access/host/src`. A read goes through
  Drizzle; a write goes through Drizzle or is listed, with its reason, in `docs/standards/tables.md`, TB-18. A raw statement not on that list fails the line.

### 8. The messy sample, seen on screen

On a fresh database, under `bun run dev`:

1. Choose "Use the sample file" (the messy sample) and go through Match and Review to Confirm. The button names the
   count, and the result reads 155 items imported. Open Items and read 155.
2. Take the import back from the Result step. Items reads none of them.
3. Import the same file again through Confirm, and the result says it adds nothing: every row Already there, counted
   from what is stored. If the take-back left the items out, the second import stores 155 again; then import it a
   third time to see it add nothing.

Write what you typed and what you read, screen by screen; put screenshots in `.scratch/shots/`.

## What the builder did not check

- No local suites, type-checks or docs checks: every test above was run by hosted CI on its pull request, never on
  this machine. The migrations of steps 12 and 15 were also applied with `sqlite3` to a copy of the populated
  cutover fixture. Rows and rowids kept, `PRAGMA foreign_key_check` clean.
- Nothing in steps 12 and 15 was seen on screen.
- Staging has not been migrated past step 11's tables. Step 17's standing deploy decision lets the migration's owner
  deploy steps 12 and 15 to staging; the violations count on staging after that deploy is still to run.

## What needs Benjamin

Only a production export, and only if line 4 finds a shipped check step 11 did not count.
