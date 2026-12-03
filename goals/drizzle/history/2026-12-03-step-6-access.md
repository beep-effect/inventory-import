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
  `package.json` exports each table file under its own exact key (`./Account.table` to `./Verification.table`) and
  `./Auth.relations`: a host takes exact keys only (PS-4), and a pattern key would also have left `src/internal/`
  reachable. `AuthTables.test.ts` asserts every `*.table.ts` has its key and no key is a pattern.
- **`Auth.relations.ts`**: `authTables` (the eight tables Better Auth addresses, keyed by its model names) and
  `authRelations`, built with `defineRelations`, with the keys and joins Better Auth's own generator writes for this
  configuration (`user.sessions`, `accounts`, `members`, `invitations`; `organization.members`, `invitations`; the
  `one` back of each).
- **Row schemas for the eight tables that had none** (`src/internal/authRows.ts`): `OrganizationRow`, `MemberRow`,
  `UserRow`, `SessionRow`, `AuthAccountRow`, `VerificationRow`, `InvitationRow` and `RateLimitRow`, each reading
  every row the migrations and Better Auth write and no stricter. Internal: only the tests read them today, and step
  13 gives each a public home when a store first uses it
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-03-the-auth-row-schemas-stay-internal-until-a-store-uses-them.md)). `activity`
  keeps the kernel's `Activity`. By SF-2 and the decision that secrets and emails are Redacted by type, a session's
  token, an account's password hash and provider tokens, a verification's identifier and value (Better Auth puts a
  reset or magic-link token in the identifier, a code or nonce in the value) and the user's and invitation's email
  decode to a `Redacted`; `rateLimit.lastRequest` decodes from milliseconds to a `DateTime.Utc`. The encoded side is
  unchanged, so the tables and the round trip are too. The redacted-audit ledger's rows on the session token and the
  stored password hash (20 and 22) said no app schema decodes them; these schemas now do, Redacted.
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
  Benjamin kept it
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-03-better-auth-core-is-pinned-for-its-own-schema-diff.md)),
  and `config-sync:check` holds it at `better-auth`'s version, as it holds the adapter (`heldTogether`, with a test of
  its refusal).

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

## For steps 8, 9 and 12: what drizzle-kit and Better Auth's Drizzle adapter make of these files

Read in drizzle-kit's source at rc.6, not run (no workspace installs drizzle-kit until step 8):

- **The baseline is the snapshot generated from the table files, never an introspection of a database.** drizzle-kit's
  SQLite introspection (`sqlTypeFrom` in its sqlite grammar) reads a stored `date` or `DATE` as `numeric` and a
  `bigint` as `integer`, while the schema side keeps the custom type's `date` and `bigint`. A diff of these files
  against an introspected database sees a type change on every date column of `user`, `session`, `account`,
  `verification`, `invitation`, `organization` and `member`, and on `rateLimit.lastRequest`, and a column type change
  puts its table in the set drizzle-kit recreates: all eight Better Auth tables would be rebuilt. `push` is already
  refused; `pull` must not seed step 8's snapshot either.
- **Until step 12 stores the TB-10 check names, a database diff rebuilds `member` and `activity`.** Introspection names
  each unnamed stored check `<table>_check_<n>`, with one counter across all tables, and checks are matched by name,
  so each named check here is a create and a drop, and either recreates the table. The condition text differs too
  (`"role" IN (...)` declared, `role IN (...)` stored), so even equal names would be an alter, which also recreates.
  `activity` is the audit trail. The same rule holds: step 8's baseline comes from the files, and only step 12's
  rebuild (after Benjamin's count) brings the names to the database.
- **`user.emailVerified` comes back from Better Auth's Drizzle adapter as 0 or 1.** The adapter keeps the factory's
  `supportsBooleans: true` and expects the column to convert (its own generator writes `integer(..., { mode:
  'boolean' })`), while `User.table.ts` declares a plain `integer` so a selected row stays `UserRow`'s encoded side.
  A reviewer's probe outside the tree (the real adapter over these tables on local D1) saw `"emailVerified":0` in
  sign-up, sign-in and getSession, where Kysely gives `false`; everything else it ran matched. Sign-in is unaffected
  (`requireEmailVerification` is false, and 0 and 1 read as false and true), but the response's shape changes when
  step 9 switches adapters. Benjamin accepted 0 or 1
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-03-better-auths-drizzle-adapter-answers-emailverified-as-stored.md)):
  the table stays a plain `integer`, and step 9's sign-in proof asserts the value that comes back.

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
- `test/HostSchemas.property.test.ts`: the eight row schemas generate only values they accept (SF-7); a stored
  account, session, verification and user decode their secrets and email to a `Redacted` that opens to the stored
  text, prints none of it as JSON, and encodes back to the stored row; `rateLimit.lastRequest` decodes to the moment
  and encodes back to the same milliseconds. The slow round trip compares each Redacted field opened, since `toEqual`
  passes on any two Redacted values.
- The comparison was seen to differ: the shapes of `member` and `activity` were dumped once from a throwaway test,
  equal but for the check names; the sensitivity test above fails each declaration it builds.

## Checks run

access-host fast (78 tests, 11 files) and slow (22 tests, 3 files); `@beep/d1` fast (130 tests, 9 files) and slow (37
tests, 3 files); both type-checks (`tsrs`, both profiles); `bun run docs:check`; `bun run check:changed`. The lockfile
and root `package.json` changed (the catalog entry), so the root configuration checks ran within `check:changed`.

After main was merged again and the `@better-auth/core` pair added to `config-sync:check`: the full `bun run check`
passed 221 of 222 tasks, `@beep/repo-cli`'s tests failing on one that ran out of its 30 s under a load average above
100; that package's tests alone then ran out of time on five (2,337 of 2,342 passed), and the five files passed alone
(168 tests); `bun run docs:check`; access-host fast (81 tests, 11 files) and slow (22 tests, 3
files); `@beep/d1` fast (130 tests, 9 files) and slow (37 tests, 3 files).

## Not checked

- drizzle-kit itself on these files: no workspace installs it until step 8, so what its snapshot or `--check` makes of
  the descending index and the named checks is not seen.
- Better Auth's Drizzle adapter on these tables, and sign-in on screen: step 9.
- Any of it on a deployed D1; local workerd only.
- The row schemas against rows Better Auth itself wrote: the round trip writes rows made in the test.
