---
type: History
title: "Step 6: access's tables, as stored today"
description: What step 6 of goals/drizzle built on 2026-12-03 - the nine tables access owns, one .table.ts each in access-host, declared as the migrations leave them; Auth.relations.ts; the reusable comparison of a table file with the database (@beep/d1/StoredTable, DrizzleShape, D1Test.storedShape); Better Auth's diffSchema test; the Drizzle round trip; what Drizzle rc.6 cannot declare exactly; the checks run and what was not checked.
from: goals/drizzle
---

# Step 6, 2026-12-03: access's tables, as stored today

Built on step 5 (`drizzle/step-5-checks`, PR #847). Nothing of a later step: no store moves to Drizzle, no migration,
no `drizzle.config.ts`, and Better Auth still runs on Kysely.

## Which tables access owns

Read from `apps/inventory/migrations/*/migration.sql` after 0001 to 0014, and from who reads and writes each table:

- Better Auth's six: `user`, `session`, `account`, `verification`, `invitation` (the organization plugin's) and
  `rateLimit`.
- `organization` and `member`.
- `activity`, the audit trail, which the row did not name: its row schema is the kernel's `Activity`, and access's
  `AuditTrailStore` reads it. Every context writes a line of it inside its own batch, but the table is access's.

`modelCall` is not access's: it belongs to usage, which has no host yet. Nothing else in the migrations is.

## What was built

- **Nine table files** in `packages/access/host/src/`: `User`, `Session`, `Account`, `Verification`, `Invitation`,
  `RateLimit`, `Organization`, `Member` and `Activity`, each `<Name>.table.ts` exporting its table under its SQL
  name. Every column keeps its stored name, type, NOT NULL, default (none of access's columns has one), primary key,
  foreign key with its ON DELETE, uniqueness and index, in the stored column order (`activity.reference` last, as
  0009's `ALTER TABLE` left it). Better Auth's `date` and `bigint` columns use `@beep/d1/DrizzleColumn`.
  `package.json` exports `./*.table` and `./Auth.relations`.
- **`Auth.relations.ts`**: `authTables` (the eight tables Better Auth addresses, keyed by its model names) and
  `authRelations`, built with `defineRelations`, with the keys and joins Better Auth's own generator writes for this
  configuration (`user.sessions`, `accounts`, `members`, `invitations`; `organization.members`, `invitations`; the
  `one` back of each).
- **Row schemas for the eight tables that had none** (`src/internal/authRows.ts`): `OrganizationRow`, `MemberRow`,
  `UserRow`, `SessionRow`, `AuthAccountRow`, `VerificationRow`, `InvitationRow` and `RateLimitRow`, each reading
  every row the migrations and Better Auth write and no stricter. Internal: only the tests read them today. `activity`
  keeps the kernel's `Activity`.
- **The comparison, in `@beep/d1`**, so step 7 reuses it for catalog: under the boundaries law any host's test may
  import the driver.
  - `@beep/d1/StoredTable` (`StoredTable.schema.ts`): the shape a table has, as data: columns, foreign keys with
    their actions, indexes with their parts (a column with its collation, or an expression) and order, unique
    constraints, checks with their optional names, and `WITHOUT ROWID`. Types and actions are read in capitals and
    SQL in one written form, so `text` and `TEXT`, `"role"` and `role` compare equal.
    An index part is a `TaggedUnion` (SF-6) that each reader builds with its case's `make`, never a `_tag` by hand;
    the type is named `StoredTable`, not `StoredShape`, since `service-shape:check` reads a name ending in `Shape` as
    a service's shape. The index-part reader is its own internal module, `indexPart.ts`, beside `sqlText.ts`.
  - `@beep/d1/DrizzleShape` (`DrizzleShape.rules.ts`): `declaredShape(table)`, what a Drizzle table declares, its SQL
    written as drizzle-kit writes it into a migration.
  - `D1Test.storedShape(name)` (`@beep/d1/D1Test`): the same shape read from SQLite: `PRAGMA table_info`,
    `foreign_key_list`, `index_list` with `index_xinfo` (an expression part's text read from the index's SQL), and
    the checks from the table's SQL in `sqlite_master`.
- **`@better-auth/core` 1.7.29** in the root catalog (exact, with Better Auth, in `.syncpackrc.json`'s groups) and as
  access-host's dev dependency: `diffSchema` and `getExpectedSchema` are exported only from its `db/internal` entry.

## What Drizzle rc.6 cannot declare exactly, and what was done

- **The two stored checks are unnamed; Drizzle's `check()` requires a name.** `member`'s
  `role IN ('admin', 'editor', 'viewer')` (0001) and `activity`'s
  `reference IS NULL OR (length(reference) = 32 AND reference NOT GLOB '*[^0-9a-f]*')` (0009, on the added column)
  are declared with their stored condition under TB-10 names, `member_role_known` and `activity_reference_trace`.
  Nothing in the database is renamed. The slow test compares the conditions and asserts the stored ones are unnamed.
  For step 12: when it rebuilds these tables, the names reach the database; until then step 8's snapshot or
  `--check` will see a name the database does not have.
- **A unique constraint is named by Drizzle, never by SQLite.** `member`'s `UNIQUE (organizationId, id)` and the
  column `UNIQUE`s (`user.email`, `session.token`, `rateLimit.key`) are stored unnamed, as SQLite's autoindexes;
  Drizzle gives each a name (`member_organizationId_id_unique`) that drizzle-kit would write. The comparison reads
  uniques by their columns only.
- **`activity_org_createdAt` is on `(organizationId, createdAt DESC)`.** Drizzle's `index().on()` takes a column or
  SQL, so `desc(t.createdAt)` is SQL, which drizzle-kit treats as an expression. SQLite stores it as the column
  `createdAt`, descending, and `declaredShape` reads the written `"createdAt" desc` back the same way, so the shapes
  are equal; what drizzle-kit's own snapshot makes of it is step 8's to see.
- **`user_email_lower_idx` is on the expression `lower(email)`**, declared as `sql\`lower(${t.email})\``; Drizzle
  writes `lower("email")`, equal once written in one form.
- **Type spelling.** Better Auth's tables were made with lowercase types (`text`, `date`, `bigint`), ours in capitals;
  Drizzle writes lowercase. SQLite keeps the type as written, so the comparison reads both in capitals.
- **Checks' place.** `activity.reference`'s check is a column constraint (0009 added it with the column); Drizzle
  declares every check on the table. SQLite holds both the same; only the text of `CREATE TABLE` differs.
- No access table has a default expression, a collation, a partial index or `WITHOUT ROWID`. (`item_org_sku`'s
  `COLLATE NOCASE` is catalog's, step 7; the comparison reads collations.)

## Tests

- `test/AuthTables.test.ts` (fast, 6 tests): Better Auth's own `diffSchema` against `getExpectedSchema` for the app's
  options (built as the `auth schema` command builds them, `test/support/authOptions.ts`), over `authTables` read as
  its Drizzle adapter reads a schema, finds nothing; it expects exactly the eight tables; and it names a missing
  table, a missing column and an unexpected required column when one is made. Every `*.table.ts` holds one table
  exported under its file's name (TB-2); every column key equals its stored name (TB-5); `misnamedChecks` is empty
  for every table and the two checks have their names (TB-10).
- `test/AccessTables.slow.test.ts` (local workerd, 4 tests): for each of the nine tables, `declaredShape` equals
  `D1Test.storedShape` on the database the migrations build (columns, foreign keys, indexes, uniques, `WITHOUT ROWID`,
  check conditions; stored checks unnamed); the stored parts most easily got wrong, read as expected (the expression
  index, `activity`'s composite key order, its check, `member`'s unique and foreign keys); a declaration that leaves
  out an index, drops a NOT NULL or renames an index is told apart; and one row of each table written by a
  Drizzle-built insert through `D1.run` and read by a Drizzle-built select through `SqlSchema.findAll`, decoded by its
  row schema to the row that went in, with `typeof` read back as `text` for a `date` and `integer` for the `bigint`.
- `@beep/d1` `test/StoredTable.test.ts` (fast, 13 tests): each new schema generates only values it accepts (SF-7);
  the decoding defaults; the SQL reader's written form, checks with and without names (not one in a comment or a
  literal), and index parts split at their top-level commas, read as a column with its collation and order, or an
  expression.
- `test/HostSchemas.property.test.ts`: the eight row schemas generate only values they accept (SF-7).
- The comparison was seen to differ: the shapes of `member` and `activity` were dumped once from a throwaway test,
  equal but for the check names; the sensitivity test above fails each declaration it builds.

## Checks run

access-host fast (78 tests, 11 files) and slow (22 tests, 3 files); `@beep/d1` fast (130 tests, 9 files) and slow (37
tests, 3 files); both type-checks (`tsrs`, both profiles); `bun run docs:check`; `bun run check:changed`. The lockfile
and root `package.json` changed (the catalog entry), so the root configuration checks ran within `check:changed`.

## Not checked

- drizzle-kit itself on these files: no workspace installs it until step 8, so what its snapshot or `--check` makes of
  the descending index and the named checks is not seen.
- Better Auth's Drizzle adapter on these tables, and sign-in on screen: step 9.
- Any of it on a deployed D1; local workerd only.
- The row schemas against rows Better Auth itself wrote: the round trip writes rows made in the test.
