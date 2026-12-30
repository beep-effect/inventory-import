---
type: Standard
title: Tables
description: How a stored table is declared with Drizzle, as Benjamin answered it on 2026-12-03 (TB-1 to TB-18) - the pins, the table kind and where it lives, stored names, the schema as the source, every invariant a check can hold and how it is named and counted, who writes and applies migrations, the batch bridge, a refused check, and Better Auth's tables; each rule with the check that holds it or the step of goals/drizzle that builds it.
tags: [engineering, database]
status: draft
reach: own
---

My rules, 2026-12-03. The work is [goals/drizzle](../../goals/drizzle/PLAN.md); the answers are the files of
`explorations/ideal-architecture/decisions/` dated 2026-12-03, each linked at its rule. Drizzle is read at
`~/YeeBois/references/drizzle-orm`, tag `v1.0.0-rc.6`; what the research found and left unchecked is in
[the scout](../../goals/drizzle/history/2026-12-03-scout.md).

**Most of this is not built yet.** Today the pins exist and are held (TB-1), the laws that place a table and keep
Drizzle in its place are built (TB-2 to TB-4), the fourteen migrations are re-housed into drizzle-kit's folders and
`db migrate` makes a local ledger name each both by its folder and by its flat file (TB-13, step 2), and the driver is
built (step 4): `@beep/d1` depends on Drizzle and holds the `Drizzle` service with its bridge into `D1.batch`
(TB-15), the reader of a refused check's name and the driver's death by it (TB-16), and the `date` and `bigint` column types
(TB-17). Step 5 built the check helper, `@beep/d1/DrizzleCheck`, which derives a column's named check from its schema
(TB-8 to TB-10). Step 6 declared access's nine tables as stored today, one `*.table.ts` each in `access-host`, with
`Auth.relations.ts` and the tests that hold them to the database (TB-2, TB-5, TB-10, TB-17). Step 7 declared
catalog's tables, 25 then and 22 now, and compared each with migrated D1. The baseline in migration 0014 was generated from these 34 table declarations. Both Workers run Better Auth through the Drizzle adapter ([Sign-in](../auth.md)). Step 13 moved access's four stores to Drizzle (TB-15): every read
and write of `access-host` is built with Drizzle, and none stays hand-written. Each rule says which step of the plan builds its check. Until then a rule is held by
review, and a rule about a file that does not exist yet holds from the first such file.

The [Drizzle skill](../agents.md) is drizzle-kit's own; where it and this page disagree, this page wins.

## The words

- **A D1 table** is one `sqliteTable(...)` declaration of `drizzle-orm/sqlite-core`, in its own `*.table.ts` file.
- **A row schema** is the Effect Schema a host decodes a stored row with (a branded `S.Opaque` struct).
- **A check** is a named `CHECK` constraint declared on a table.
- **A rebuild** is a migration that makes a table again to change what SQLite cannot alter in place (adding a check
  to a table that holds rows is one).
- **The bridge** is what turns a query built with Drizzle into the statement our `D1.batch` runs.

## The rules

### TB-1. drizzle-orm and drizzle-kit are pinned exactly, and move together

`drizzle-orm` and `drizzle-kit` are exactly `1.0.0-rc.6` in the root's `catalog`, and move by hand as one pair, in
one commit, after reading what changed. `@better-auth/drizzle-adapter` and `@better-auth/core` are exactly the version of `better-auth` (the
ones `better-auth` itself depends on) and move with it; the core's `diffSchema` is read by access-host's test
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-better-auth-core-is-pinned-for-its-own-schema-diff.md)). `@alchemy.run/better-auth` asks for exactly `1.0.0-rc.5` as
an optional peer; that mismatch is accepted
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-drizzle-is-pinned-at-rc6.md)). A package asks
for each as `"catalog:"`.

Built. `config-sync:check`, in `bun run check`, refuses each of the four, and `better-auth`, written as a
range in the root's `catalog`, whatever the `semverGroups` of `.syncpackrc.json` say (its rule pins holds the three
pairs exact on its own); `drizzle-kit` at another version than `drizzle-orm`, and `@better-auth/drizzle-adapter` or
`@better-auth/core` at another version than `better-auth`; the one that follows in the catalog without its lead; and any of the five declared
by a package while the catalog does not name it
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-config-sync-holds-the-exact-pins.md);
[Versions and configuration kept in step](../sync-commands.md)). `.syncpackrc.json` keeps all four out of
`bun run beep deps update` (its `updateGroups`, each with how to move it). Once a package asks for one,
`bun run version-sync`, in `bun run check`, refuses a version written in place of `"catalog:"`. Whether a pair moved
"after reading what changed" is review's.

Check: `bun run beep config-sync --check`, `bun run version-sync`

### TB-2. A table is its own kind: one table a file

A table lives in `<Name>.table.ts`, the file named in PascalCase for its table, the const exported under the SQL
table name, with its indexes and checks in the same file:

```ts
export const itemRow = sqliteTable("itemRow", { ... }, (t) => [ ... ])
```

A `relations` kind is added when a query first needs one. drizzle-kit reads a glob of `*.table.ts`, never a barrel
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-table-is-its-own-kind.md)).

Built in part. `table` and `relations` are kinds of the registry (`Kinds.schema.ts`), held by a host alone,
so `bun run beep laws block-files`, in `bun run check`, refuses a `.table.ts` or a `.relations.ts` in any other
layer, and `bun run beep laws boundaries` refuses a `.table.ts` that re-exports anything but another `.table.ts`. That
a file holds one table, exported under its SQL name, and exports nothing it imported from another file of its host,
is held by its host's test (step 6): `packages/access/host/test/AuthTables.test.ts` reads every `*.table.ts` of the
host and asserts each exports one table, under the file's name in camelCase, with that SQL name. Catalog's
`CatalogTables.test.ts` holds the same rule for its 25 files and their exact package entries. No law reads a
table's declaration.

The PostgreSQL copy of the inventory declares its two tables in
[`comparisonRow.ts`](../../packages/catalog/host/src/internal/comparisonRow.ts) and
[`comparisonBuild.ts`](../../packages/catalog/host/src/internal/comparisonBuild.ts), one `pgTable` a file under the
host's `src/internal/`. They must never be named `*.table.ts`, because drizzle-kit would then write them into D1's
migrations. Their own migrations are the statements in
[`comparisonMigrations.ts`](../../packages/catalog/host/src/internal/comparisonMigrations.ts), which `@beep/postgres`
applies and records in a ledger inside the copy's database.

Check: `bun run beep laws block-files`, `bun run beep laws boundaries`

### TB-3. Tables live in their context's host

This rule covers D1. The optional local layer holds one private `pgTable` per camelCase module under
[`src/internal/`](../../packages/catalog/local/src/internal/), following the [internal module rules](internals.md).
Only its worker uses those tables. Three hold the private file (`privateDraft`, `privatePiece`, `privatePress`) and
two how it is shared: `sharedDraft` the state of the upload, `sharedChoice` how far each choice has come. Four hold
the copy of the inventory: `comparisonReplica` and `comparisonCheckpoint` what the feed sent and how far it
was read, `comparisonRow` and `comparisonCoverage` what was last found complete. A migration for them is a step
appended to [`migrations.ts`](../../packages/catalog/local/src/internal/migrations.ts), never an edit of an earlier
one. The D1 migration glob stays scoped to hosts.

Catalog's tables are in `catalog-host`; access's and Better Auth's in `access-host`. A host may import another
context's `.table.ts` files, so a foreign key across contexts is typed, and nothing else of that host
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-tables-live-in-each-contexts-host.md)).

Built. `bun run beep laws boundaries` lets a host declare another context's host and import from it each
entry whose file is a `.table.ts`, and refuses any other entry of it, a type, a `.relations.ts` and a test's import
included; a contract, a domain and a web package still may not declare another context's host.

Check: `bun run beep laws boundaries`

### TB-4. Drizzle stays out of contract, domain, kernel and web

The [browser database decision](../../explorations/ideal-architecture/decisions/2026-12-21-local-import-database-boundary.md)
adds two exceptions for worker source. `bun run beep laws boundaries` checks their manifests, imports and public entries.

- `@beep/pglite` uses `@electric-sql/pglite`, `@effect/sql-pglite/PgliteClient`,
  `@effect/sql-pglite/PgliteMigrator`, `effect/sql/SqlClient` and `drizzle-orm/effect-pglite`. It exposes only
  `./Database`. Web Locks come from `@beep/browser/Locks` and `@beep/browser/Window`. Its rollback test can declare a fixture with `drizzle-orm/pg-core`.
- `@inventory/catalog-local` uses `@beep/pglite/Database`, `drizzle-orm` and `drizzle-orm/pg-core`. It alone may
  import `@electric-sql/client`, which reads the inventory feed in the worker.
  Catalog web and the app’s browser code can use only its `./Draft` schema and `./Workspace` browser facade.
  Keep raw clients, tables and queries private. Bundle the worker migrations. Neither package may import
  Drizzle Kit, a Node migration loader, a server host or a D1 driver.

On the server, `drizzle-orm` and `drizzle-kit` are imported only in `@beep/d1`, `@beep/better-auth`, `@beep/postgres`,
the hosts, the app's server and CLI, and `drizzle.config.ts`. One table import in a contract would ship sqlite-core to the browser
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-law-keeps-drizzle-out-of-contract-domain-kernel-and-web.md)).
Two more places may import Drizzle and a host's tables: the app's server tests, `apps/inventory/test/server/`, for
step 8's parity test, and the model Worker's source, `apps/model/src/`, which has no browser code; no other folder of
either app's tests
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-drizzle-is-allowed-in-the-apps-server-tests-and-the-model-worker.md)).
The app imports a host, any file of it and a type included, only on its server side: its `src/server/`, `cli/` and
`drizzle.config.ts`, `apps/inventory/test/server/`, and anywhere in `apps/model/`
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-app-imports-a-host-only-on-its-server-side.md)).
The rest of the app is its browser code, and of `@beep/d1`, `@beep/better-auth` and `@beep/postgres` it imports only the browser half,
`@beep/better-auth/Client` and `/ClientSchema`, as a web package does
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-apps-browser-code-takes-only-a-drivers-browser-half.md)).

Built. `bun run beep laws boundaries`, in `bun run check`, refuses a workspace other than those three drivers,
a host or an app, and the repository's root, that declares `drizzle-orm`, `drizzle-kit` or
`@better-auth/drizzle-adapter` or maps a `#` alias of its `imports` to one; and an import of any of them, or of an
entry that loads one (`better-auth/adapters/drizzle`, `@alchemy.run/better-auth/Drizzle`), a type, a `require()` and a
`#` alias included, in any code file of a workspace (every folder but `node_modules`, a hidden one, `dist` and
`coverage`) or of the root outside those three drivers, a host, an app's `src/server/` and `cli/`, its
`drizzle.config.ts`, `apps/inventory/test/server/` and `apps/model/src/` (`drizzleAppPlaces`), each with what to
write instead. Outside those places the app imports no host's `.table.ts` or `.relations.ts`, and a web package
imports only `@beep/better-auth/Client` and `/ClientSchema` of those three drivers. Outside the app's server side
(`hostAppPlaces`) the app imports no entry of a host (`HostOutside`) and no entry of those three drivers but their
browser half (`BrowserServerHalf`), a type, a test, a `#` alias and a configuration file such as `vite.config.ts`
included, so a host's adapter or `@beep/d1/Drizzle`, which load Drizzle through another file of their package, stays
out of the browser. Each starts at zero.

Check: `bun run beep laws boundaries`

### TB-5. Stored names stay, and a migration folder is named

Every stored table, column and index keeps its name. A Drizzle column key equals its SQL name, in our camelCase,
with no casing transform. A new migration folder is `<timestamp>_<snake_case name>`, the name required; a re-housed
one keeps its old name after the timestamp
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-stored-names-stay-and-migration-folders-are-named.md)).

A host's tests hold its table files to the database the migrations build:
`declaredShape(table)` (`@beep/d1/DrizzleShape`) reads what a Drizzle table declares, `D1Test.storedShape(name)`
(`@beep/d1/D1Test`) reads the same shape from SQLite (`PRAGMA table_info`, `foreign_key_list`, `index_list` with
`index_xinfo`, and the checks in `sqlite_master`), both decoded by `@beep/d1/StoredTable`; access's slow test
(`AccessTables.slow.test.ts`) asserts they are equal for every table, and `AuthTables.test.ts` that every column key
equals its stored name. Catalog's `CatalogTables.slow.test.ts` and `CatalogTables.test.ts` hold the same two rules,
including literal defaults, the partial expiry index and the NOCASE SKU index. Generation requires a name in snake_case. The read-only check compares snapshot entities and the shapes read from a freshly migrated D1. It compares check predicates because the names in the declarations have yet to be installed by a rebuild.

Check: `bun run db:make-migrations -- --check`

### TB-6. The row schema is the source; the table sits beside it

The Effect Schema stays the source of what a row is, and the decode boundary stays where it is. The table is written
beside it, the check helper deriving what it can (TB-8). Schemas are never derived from tables: `createSelectSchema`
gives plain structs, with no brands and null for Option
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-schema-is-the-source-the-table-sits-beside-it.md)).

The host tests compare declared columns with the encoded fields of each complete stored row. The tests live in the owning hosts because the codecs are internal. Catalog checks each member of a union and exercises a stored fixture. Access also encodes a complete row as part of its D1 round trip.

Check: `bun run check:full`

### TB-7. A table carries every invariant it can hold

Every rule the table definition can express is on the table: not-null, unique, foreign keys and checks. The Effect
Schema is the first layer, the table the second. A check is never stricter than its schema
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-tables-carry-every-invariant-a-check-can-hold.md)).

Every column of every declared table has a named check, `<table>_<column>_<rule>`, and every check is named after a
column of its table. A derived check comes from the table's row (`catalogChecks`, `authChecks`, `activityChecks`); a
hand-written one has a property test as its twin (TB-8). The law holds every table, so it keeps no ledger.
`apps/inventory/test/server/MigrationCommands.slow.test.ts` tests both of its refusals.

Check: `bun run db:make-migrations -- --check`

### TB-8. A finite rule is derived; any other has a property test as its twin

A finite rule is derived from the schema by the check helper: a `LiteralKit`'s literals become an `IN` list, an
integer, range or length filter becomes a range or `length()` check, an Option becomes a `NULL` branch. A pattern, or
a rule across columns, is written by hand with a property test as its twin, as
`packages/catalog/host/test/HandWrittenChecks.slow.test.ts` does
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-checks-are-derived-where-finite-and-tested-where-not.md)).
The helper is small and ours, beside the tables, borrowing beep-effect's `@beep/effect-drizzle` conventions; a note
goes upstream so that package can replace it later, and sending it is Benjamin's
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-check-helper-is-thin-and-local.md)).

Built in part (step 5). The helper is `@beep/d1/DrizzleCheck` (`packages/drivers/d1/src/DrizzleCheck.rules.ts`),
in the driver rather than a foundation package because TB-4 keeps `drizzle-orm` out of every foundation package; a
host's table imports it as it imports `@beep/d1/DrizzleColumn`. `ruleOf` reads a column's schema on its encoded side
into a `ColumnRule` (`@beep/d1/CheckRule`): a `LiteralKit` or any `S.Literals` becomes a list, `isInt` an integer,
`isGreaterThan`, `isGreaterThanOrEqualTo`, `isLessThan`, `isLessThanOrEqualTo` and `isBetween` a range (the tighter
end kept), `isMinLength`, `isMaxLength` and `isBetweenLength` a length, a `null` member (an `Option` stored as NULL)
the NULL branch, a union its members. A filter it does not read (a pattern, `isFinite`, `isMultipleOf`, a count of
code points) is left out, so the check says less, never more; a schema whose encoded side it cannot read at all (an
object, a `bigint`, a union with such a member) derives no check (`derivedCheck` gives none, `ruleOf` gives `None`).
`holds` writes the rule as SQL: the column through Drizzle, quoted as SQLite quotes a name, and every literal as SQL
text with `'` doubled, never a bound value. A length counts what the schema counts (UTF-16 code units), which SQLite
cannot count: the fewest is held by the text's bytes and the most by its characters, exact for ASCII text and weaker
beyond it, never stricter. An integer is SQLite's integer, which takes more than `isInt`: `isInt` takes only
JavaScript's safe integers (to 2^53 − 1), while an INTEGER column stores any whole number below 2^63 as an integer, so
a check with no end of range on that side takes the whole numbers from 2^53 to below 2^63 that its schema refuses;
2^63 and beyond stay reals and are refused. A number literal or end is typed and written as SQLite stores it: a
whole number above -2^63 and below 2^63 as an integer with every digit (JavaScript writes 2^62 as
4611686018427388000, which SQLite would read as another integer), any other as a real, so a list holding 1e21 takes
1e21 on an INTEGER or NUMERIC column. `allOf` folds a hand-written rule into the same check.
`packages/drivers/d1/test/DrizzleCheck.test.ts` holds the SQL text for each kind of schema and what it leaves out;
`packages/drivers/d1/test/DrizzleCheck.slow.test.ts`, on local workerd, makes tables with the `CREATE TABLE`
drizzle-kit would write for the helper's checks and runs a property for each helper: a list, an integer range, a
nullable one, a range of reals, a length and a bit each take exactly the values their schema takes and refuse the
rest (a length over ASCII text; over text of any code points, every text its schema takes), each refusal dying as
`D1CheckRefused` with the helper's name. The property on the nullable integer with no upper end (`order`) draws no
whole number beyond the safe integers; a test of its own writes 2^53, 2^53 + 2 and 2^62 there and sees each taken, and
2^63 and 10^300 refused. Another writes a list of 1e21, -2^63, 2^62 and 2 on an INTEGER and a NUMERIC column, and a
range from 2^62, and sees each take exactly what its schema takes. The twins of the hand-written rules: the auth
tables' in `apps/inventory/test/server/AuthChecks.slow.test.ts`; `importBatchRow`'s rules across columns in
`packages/catalog/host/test/HandWrittenChecks.slow.test.ts`; and
`activity_reference_trace` in `packages/access/host/test/ActivityChecks.slow.test.ts`.

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

### TB-9. Every typed column has a type guard

SQLite does not type a column (`quantityOnHand >= 0` accepts `'abc'` and `21.5`), and drizzle cannot declare a
STRICT table. So every INTEGER and TEXT column whose schema fixes the type gets `typeof(col)` folded into its one
named check. Each guard is subject to TB-11
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-every-typed-column-gets-a-type-guard.md)).

Built in part (step 5). Every check `ruleOf` derives starts with the guard: `typeof(col) = 'text'` for a
string, `'integer'` for `isInt` or a list of integers and booleans, `IN ('integer', 'real')` for any other number
(`typeGuard` writes it alone). A list of literals of several types is one branch for each type, its guard and its own
literals (`(typeof(col) = 'text' AND col IN ('a')) OR (typeof(col) = 'integer' AND col IN (1))`), because SQLite
compares in the column's affinity and a TEXT column's `'1'` equals `1`. The guard is written for the column's
affinity (`affinityOf`, SQLite's rules on the declared type): D1 binds every number as a real, which an INTEGER or
NUMERIC column stores whole as an integer but a REAL column keeps a real, so on a REAL column an integer is
`typeof(col) = 'real' AND col = CAST(col AS INTEGER)` (on a BLOB column `IN ('integer', 'real')` and whole). Where an
affinity turns a value into another type (a number on a TEXT column, a text of digits on an INTEGER one) the stored
value would not read back as its schema's, and the guard refuses it. On a TEXT column the guard holds NULL out; on a
column of another type it holds the other types out too.
`DrizzleCheck.slow.test.ts` shows an integer column refusing reals and words, a real column refusing words, an
integer on a REAL column taking exactly its whole numbers, a list of `"a"` and `1` refusing the text `'1'`, and
Better Auth's `date` column (`@beep/d1/DrizzleColumn`, NUMERIC) taking every instant `D1Instant` writes and refusing
every number. Not built: step 15's law (TB-7).

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

### TB-10. A check is named `<table>_<column>_<rule>`

In our camelCase, as the indexes are named: `item_uom_known`, `item_quantityOnHand_count`,
`importBatchRow_takeBack_together`. The name is what a log line or a test matches, never a row
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-check-is-named-table-column-rule.md)).

Built in part (step 5). `checkName({ table, column, rule })` (`@beep/d1/DrizzleCheck`) writes the name, each
part a literal the type checks: a part of another form, or one held in a `string`, does not compile. `derivedCheck`
checks the whole name the same way (`WrittenCheckName`): a hyphen, four parts, an empty part or a name held in a
`string` does not compile where a check is built either. It writes what
`CheckName` (`@beep/d1/D1Check`, step 4) encodes, so the driver reads a refused helper-built check back into the same
parts (`DrizzleCheck.test.ts`, a property over every `CheckName`; the slow test's refusals die with the helper's
name). `misnamedChecks(table)` lists a table's checks whose name is not a `CheckName`, names another table, or names
a column the table does not have; a table's test asserts it is empty (access's, step 6: `AuthTables.test.ts`). The two
checks the migrations store on access's tables are unnamed; their table files declare them under this rule's names,
and the database keeps them unnamed until step 12 rebuilds those tables. Not built: step 15's law refusing a check of
another form. Catalog's test (`CatalogTables.test.ts`) asserts the same of every catalog table.

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

### TB-11. A check ships only where no stored row breaks it

Adding a check to a table that holds rows rebuilds it, and one breaking row fails the whole migration. So a command
counts the rows that break each rule (`WHERE NOT (rule)`) on each stage, and a check ships only where the count is
zero everywhere. A rule with rows against it comes to Benjamin as one question: the rule, its row count and one
example. No stored row is changed. For production, Benjamin approves the exact export and an agent runs the count
([step 11](../../goals/drizzle/PLAN.md#benjamins-steps)).

Run `bun run beep app db violations --database /path/to/inventory.sqlite` on a restored SQLite copy. The
[local counts](../../explorations/ideal-architecture/research/2026-12-03-local-violations.md) cover two databases at migration 0016.
On 2026-12-04 the exports of [staging](../../goals/drizzle/history/2026-12-03-step-10-violations.md) and
[production](../../goals/drizzle/history/2026-12-04-step-11-production.md) had no row against any rule. No stage is
deployed now, so a new check is counted on local databases only.

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

### TB-12. Alchemy applies migrations; drizzle-kit generates them

Alchemy applies migrations on every deployed stage and in `bun run dev`, on its own ledger,
`__alchemy_migrations`; `migrations.table` is never set on the D1 resource. `db migrate` stays the app's command for
the plain-Vite local database. drizzle-kit generates migrations, checks them and runs studio on a local database, and
never runs `migrate` or `push` against a database Alchemy manages
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-alchemy-applies-migrations-drizzle-kit-generates-them.md)).
Each is a command of the app's CLI (`db migrate`, `db make-migrations --name <n> [--custom] [--check]`,
`db studio [--target dev|vite]`), with root forwarding names for migrate and make-migrations only, never a `drizzle-kit` line of its own
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-db-scripts-are-app-cli-commands.md);
[Commands only](commands-only.md)).

Run `bun run db:make-migrations -- --check` to check the snapshot and all migrated tables. CI runs the app's `db:check` task before its type-check. Generate a named migration with `--name add_item_index` or a hand-written one with `--custom`. From the app, `bun run db:studio --target dev` selects Alchemy local and `--target vite` selects Wrangler local. Studio binds to 127.0.0.1 on port 4983 (overridable with `INVENTORY_STUDIO_PORT`) and refuses a missing or ambiguous database after excluding the runtime’s metadata.sqlite. For a rename the generator cannot resolve, use the named custom migration and write the intended SQL. Its snapshot records the new declarations.

Check: `bun run db:make-migrations -- --check`, `bun run check:full`

### TB-13. Nothing applied is rewritten

The fourteen migrations move byte for byte into `<timestamp>_<old name>/migration.sql`, in their old order and in
one commit, so Alchemy's hash of each is unchanged and nothing runs again; the baseline `snapshot.json` sits in the
fourteenth folder
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-fourteen-migrations-are-rehoused-byte-for-byte.md)).
Before it applies anything and again after, `db migrate` makes a local `d1_migrations` ledger name each of the
fourteen both ways: a row under either the flat name or the folder path gets its missing twin, with that row's applied
time, and nothing is renamed, so local data is kept. wrangler passes over a row that names no file, so a checkout from
before the re-housing (flat files) and one after (folders) both find each applied, on every ledger `db migrate` has run
on: fresh, flat through the fourteen or behind them, half-done, or renamed to folder rows by the earlier build. Each
run is one statement, all of it or none; a half-done ledger is completed, and a second run adds nothing
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-db-migrate-adds-the-missing-twin-of-each-ledger-row.md)).
A ledger written by wrangler alone after the re-housing lacks the flat rows until the next `db migrate`.

Built in step 2. `apps/inventory/test/server/MigrationsRehoused.slow.test.ts` reads each folder's hash with
the installed `@alchemy.run/sql` and finds the flat file's, then migrates a database from the flat folder as
`v0.7.0` held it (0001 to 0008) and as the commit before the re-housing did (0001 to 0014), then from the folders:
each applied row keeps its id, hash and time under its folder's name, nothing runs twice, and a second run changes
nothing. `apps/inventory/cli/test/MigrateLedger.slow.test.ts` runs `db migrate` with the real wrangler on a fresh
database, on one wrangler made from all fourteen flat files, on one made from the flat files through 0012 (it ends
with 28 rows), on a half-done ledger and on one the earlier build of step 2 renamed, and a second time on each: after
every run the configuration from before the re-housing, with all fourteen flat files, and the one after both find
nothing to apply.

Check: `bun run test`

### TB-14. A rebuild is written by hand, on migration 0008's pattern

drizzle-kit writes the additive migrations. Every rebuild is a `--custom` migration written by hand as
migration 0008 (`20261123060612_0008_item_checks/migration.sql`) is: `rowid` copied, children first, `PRAGMA defer_foreign_keys`, triggers made again and the
search index refilled. No migration contains `PRAGMA foreign_keys`: it does nothing inside a transaction, D1 runs
a migration as one batch, and a generated rebuild that relies on it deletes cascade children (reproduced on SQLite
inside a transaction, not yet on D1)
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-table-rebuild-is-written-by-hand-under-a-law.md)).

A rebuild of `confirmPlan` makes its trigger `confirmPlanGeneration` (migration 0013) again, as a rebuild of `itemRow`
makes the three search triggers and the three change-log triggers again. `DROP TABLE` fires no delete trigger, so a
rebuild of `itemRow` also gives every row of `changeLogHead` a new `source`
(`UPDATE changeLogHead SET source = lower(hex(randomblob(16)))`): each copy fed from the log is then built again.
`packages/catalog/host/test/ChangeLogTriggers.slow.test.ts` runs such a rebuild.

A rebuild that drizzle-kit cannot declare in full is written as the earlier migration wrote it: the
`confirmPlanPiece` reference stays `DEFERRABLE INITIALLY DEFERRED`.

The migration check refuses a migration with `PRAGMA foreign_keys`, and
`apps/inventory/test/server/ItemSearch.slow.test.ts` reads the seven triggers a migrated database holds (the three
search triggers, the three change-log triggers and `confirmPlanGeneration`).

A migration that drops a table children point at drops the children first. A rebuild that keeps its rows is proved
on a database filled at the migration before it: `apps/inventory/test/server/MigrationsRehoused.slow.test.ts` compares
every living table's rows, `rowid` included, the table's indexes and what the lists, the Result step and Activity answer,
before `20261226225348_old_import_tables_gone` and after it.

Check: `bun run db:make-migrations -- --check`, `bun run test`

### TB-15. Our queries use Drizzle's core builders; writes run in our batch

One `Drizzle` service, `@beep/d1/Drizzle` (`src/Drizzle.service.ts` in the D1 driver), built from the `D1Client` both
Workers provide, imports nothing of Alchemy and runs no query while it is built
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-drizzle-service-is-beep-d1-drizzle.md)).
A read is a select with explicit joins; our code uses no `db.query` (relations exist only in `access-host`'s
`Auth.relations.ts`, for Better Auth) and no `db.transaction`
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-our-queries-use-drizzles-core-builders-only.md)).
Reads run through `drizzle-orm/effect-d1`. A write is built with Drizzle inside `Effect.try` (a builder can throw),
turned into a statement by the bridge and run in `D1.batch`, beside any hand-written statement, so every atomic write
stays one batch. A long list still goes as `json_each` pieces, since D1 binds at most 100 values
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-drizzle-writes-run-in-effects-sql-batch.md)).

Built in step 4. `@beep/d1/Drizzle` (`Drizzle.layer` over the `D1Client` in context, `paramsInErrors` off, no
relations) never hands out effect-d1's database: a read sees only the select builders (`DrizzleReads`: `select`,
`selectDistinct`, `$with`, `with`'s selects, `$count`), so an insert, `run`, `transaction` or `db.query` written there
does not compile, and the write builders exist only inside `Drizzle.statement`'s `build`, which returns a query rather
than running one. `Drizzle.statement` encodes a request, builds the write inside `Effect.try` and hands its `.toSQL()`
to the client as the statement `D1.run` and `D1.batch` take; a builder that throws, more than 100 bound values
(`D1TooManyValues`), or an answered field that is not a column under its own stored name (`DrizzleAnswerRefused`) is a
`D1Error` at `encode`, and nothing of its batch is sent. Its `Result` decodes the rows as D1 answers them, keyed by the
stored column names and holding the stored values, so a RETURNING answers columns under their own names
(`.returning()`, `.returning({ id: t.id })`), an expression answers only under the name its `.as` gives it, keyed by
that name (`{ n: sql\`count(*)\`.as("n") }`, which drizzle writes as `count(*) as "n"`), and a column under another key
is refused. `Drizzle.query` is a read for `SqlSchema`'s
`execute`, refused at `encode` past 100 bound values too.
`packages/drivers/d1/test/Drizzle.slow.test.ts` runs, on local workerd: a Drizzle-built insert read back by a Drizzle
select and decoded by its row schema; a Drizzle-built and a hand-written insert committing in one batch, either
first; a batch writing neither when the hand-written one breaks the primary key, or when the Drizzle-built one breaks
a check; `set({})` failing at `encode` alone and in a batch; a RETURNING decoded under its stored names and an aliased
one refused, alone and in a batch, with nothing written; a count answered under its own `.as`; and 100 bound values run while 101 are refused at `encode`
by the bridge and by `Drizzle.query`, where a hand-written statement of 101 is refused by workerd itself ("too many SQL
variables", a `D1Error` at `execute`). `test/Drizzle.test.ts` holds the narrowed types, refuses an alias, an
expression without `.as` or under another key, and 101 values without reading anything of the client, and builds the layer over a client that counts
every read of it: none. `apps/model/test/Database.slow.test.ts` builds `Drizzle` over the model Worker's deferred
client in one execution with a hand-written write; it runs no Drizzle query, since that folder may import neither
`drizzle-orm` nor a table. No law refuses a raw write through the `D1Client` or the `SqlClient`; review holds that, as
before Drizzle.

Used by access's stores since step 13: `PeopleStore`, `MemberDirectory`, `AuditTrailStore` and `ReaderPreferences`
in `access-host` read through `Drizzle.query` (bound once where each store's Layer is built, `internal/reads.ts`) and
build every write with `Drizzle.statement`, such as a language change. `PeopleStore` only reads: a membership, a role
change and a removal are written by `MemberRowStore`, each in one batch with its audit line. Each store provides `Drizzle.layer` itself, so a Worker gives it the `D1Client` it
already has, and its requirement names `D1Client` in place of `SqlClient`. Nothing of them stays hand-written.
`packages/access/host/test/AccessD1.slow.test.ts` runs their reads and writes on local workerd (the list, the
account names, the audit lines, a language change); `StorageRefused.test.ts` refuses every read and batch as `StorageUnavailable`
over a binding that fails.

Check: `bun run test`

### TB-16. A refused check is a named defect

Every write is decoded by its schema first, and a check is never stricter than its schema, so a refusal means the
two layers disagree. The driver reads the check's name from D1's message and dies with its own defect,
`D1CheckRefused { table, check }`, naming the table and the check; the person sees the "on our side" sentence with a
reference ([Errors](errors.md)). An unnamed check, a `UNIQUE`, `NOT NULL` or `FOREIGN KEY` failure stays a `D1Error`
at `execute`. No row content is shown or logged, and drizzle's `paramsInErrors` stays off
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-refused-check-is-a-named-defect.md); the
defect is the driver's, not an `Invariant`, which `@beep/d1` may not import:
[decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-refused-check-dies-as-the-drivers-d1checkrefused.md)).

Built in step 4. `refusedCheck` (`@beep/d1/D1Check`) reads the name from D1's message
(`CHECK constraint failed: <name>: SQLITE_CONSTRAINT …`), following a `D1Error`, a `SqlError`'s `reason` or a `Cause`
down to it, and keeps only a name that decodes as a `CheckName` (TB-10's form); an unnamed check, a `UNIQUE` or a
`FOREIGN KEY` failure names none. `D1.run` and `D1.batch` read every SQL failure through it
(`D1CheckRefused.orExecution`): a named check dies with `D1CheckRefused`, anything else is the `D1Error` it was.
`packages/drivers/d1/test/Drizzle.slow.test.ts`, on local workerd: a Drizzle-built and a hand-written statement each
refused by `checked_body_nonempty` in a batch, and each refused by the type guard `checked_count_count` through
`D1.run`, die with `D1CheckRefused` and fail with nothing; no row of the four lands, and no bound value is in
`Cause.pretty`; an unnamed check, a primary key and a `NOT NULL` column stay a `D1Error` at `execute`.
`test/Drizzle.test.ts` reads each message form and holds the die and the `D1Error` for each (a `FOREIGN KEY` among
them), the defect's message and its encoded form; `apps/model/test/Database.slow.test.ts` sees the model Worker's
batch refused by `note_body_nonempty` die with it, writing neither row. No product migration names a check yet (all
are unnamed until step 12), so no product write changes its failure. Not checked: the message's text on a deployed
D1.

Check: `bun run test`

### TB-17. Better Auth's tables are ours, and it reaches them through its Drizzle adapter

We declare Better Auth's six tables as Drizzle tables in `access-host`, beside `organization` and `member`, with the
indexes its performance guide recommends and our checks
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-we-own-better-auths-tables-and-it-uses-its-drizzle-adapter.md)).
Its `date` and `bigint` columns are two `customType` helpers in `@beep/d1` (ISO text and a number), so no auth table
is rebuilt
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-auth-date-and-bigint-columns-are-custom-types.md)).
The site Worker gives `drizzleAdapter` a plain Promise `drizzle-orm/d1` instance over the same binding and tables
(provider sqlite, transactions off, camelCase) and imports `better-auth/minimal`; the model Worker uses
`@alchemy.run/better-auth/Drizzle`
([plain instance](../../explorations/ideal-architecture/decisions/2026-12-03-better-auth-gets-a-plain-drizzle-d1-instance.md),
[minimal](../../explorations/ideal-architecture/decisions/2026-12-03-the-site-worker-uses-better-auth-minimal.md),
[model Worker](../../explorations/ideal-architecture/decisions/2026-12-03-the-model-worker-uses-alchemys-better-auth-drizzle-layer.md)).
Joins are on, with an index `member(userId, createdAt)`
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-better-auth-joins-on-and-an-earliest-membership-index.md)).

Its structural checks come now: id shape, booleans `IN (0,1)`, dates as ISO text, `expiresAt > createdAt`, rate-limit
counts not negative, `email = lower(email)`, the `invitation.status` and `member.role` lists. A product rule
(`account.providerId`, a slug pattern, trimmed email, a removed member's user link, dropping `invitation`) is
Benjamin's, asked on its own with its row count and an example
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-better-auths-tables-get-structural-checks-now.md)).

Built in part. The two column types are `date` and `bigint` of `@beep/d1/DrizzleColumn` (step 4): each holds
the row schema's encoded value (ISO text, a number), and a `Date` given to `date` is written as its ISO text.
`packages/drivers/d1/test/Drizzle.slow.test.ts` writes both through a plain `drizzle-orm/d1` instance on the binding,
reads `typeof` text and integer back, reads them unchanged through effect-d1, and compares a `where` on the date as
text; `test/Drizzle.test.ts` writes a `Date` through the column. Step 6 declared the tables, as stored today, in
`access-host`: `AuthTables.test.ts` runs Better Auth's own `diffSchema` against its expected schema for the app's
options and finds nothing to add or change, and `AccessTables.slow.test.ts` holds each table to the database the
migrations build and sends one row of each through a Drizzle insert and select, its `date` and `bigint` columns
included. Its Drizzle adapter answers `user.emailVerified` as stored, 0 or 1, where Kysely gives `false` or `true`;
that is accepted, and step 9's sign-in proof asserts the value that comes back
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-better-auths-drizzle-adapter-answers-emailverified-as-stored.md)).
The row schemas of the eight auth tables stay internal to `access-host` until a store uses them
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-auth-row-schemas-stay-internal-until-a-store-uses-them.md)).
Step 9 runs both Workers on these tables. The screen walk and shared-cookie test are recorded in the
[step 9 history](../../goals/drizzle/history/2026-12-03-step-9-auth.md). Step 12 ships the checks
and the index with the query-plan test.

Check: `bun run test`

### TB-18. What stays hand-written SQL is listed here, with its reason

Drizzle cannot declare everything we store, and some statements it cannot build. Each one stays hand-written and is
listed below with its reason: what a migration writes by hand, and the parts of a store's Drizzle-built statements
written as SQL text that are a statement or a source of their own. An expression inside a Drizzle-built statement
(a comparison, a `CASE`, a JSON function on a column) is Drizzle's `sql` template, not a statement, and is not listed.

Judged: the reviewer (`.claude/agents/reviewer.md`), and at step 16 of goals/drizzle a reader who did not build it

## What stays hand-written SQL

| What | Where | Why |
| --- | --- | --- |
| The FTS5 search table `itemRowSearch` | a migration | Drizzle has no virtual table |
| The search triggers `itemRow_search_insert`, `itemRow_search_update` and `itemRow_search_delete` | a migration (`20261215064244_item_row_pages`) | Drizzle has no trigger |
| The change-log triggers `itemRow_change_insert`, `itemRow_change_update` and `itemRow_change_delete` | a migration (`20261229135259_change_log`) | Drizzle has no trigger |
| The trigger `confirmPlanGeneration` on `confirmPlan` | a migration (0013) | Drizzle has no trigger |
| The deferral of the cascading reference from `confirmPlanPiece` to `confirmPlan` | migration 0012, checked in `CatalogTables.slow.test.ts` | Drizzle cannot declare `DEFERRABLE` |
| `itemRowSearch_data`, `itemRowSearch_idx`, `itemRowSearch_content`, `itemRowSearch_docsize`, `itemRowSearch_config` | SQLite | FTS5 owns its data blocks, index, content, document sizes and configuration, respectively |
| `d1_migrations`, `__alchemy_migrations`, `__drizzle_migrations` | Migration tools | Wrangler, Alchemy and drizzle-kit own their respective ledgers. Generating a migration never creates a ledger. |
| Every table rebuild | a `--custom` migration | TB-14 |
| A one-row source, `(SELECT 1)`, under an `INSERT … SELECT` that writes only when its `WHERE` holds | `ConfirmPlanStore`, `DraftStore`, `ImportBatchStore` and `ItemRowStore`; `auditLine` and `importUploads` in `catalog-host`'s `internal/` | Drizzle builds a select only from a source (`from`), and a guarded write must write nothing in the same statement when its guard fails |
| `json_each(?)` as a source: a list's rows or keys bound as one JSON value | `ImportBatchStore` and `DraftStore` (with `pieces`, which makes the value), and `itemPageReads` | Drizzle has no table-valued function, and one bound value keeps a long list under D1's 100 bound values a statement (`D1BoundValuesLimit`) |
| `IN (SELECT value FROM json_each(?))` and its `NOT IN` | `ItemRowStore` and `DraftStore`; `importFailed`, `itemRowReads` and `itemPageReads` | `inArray` binds one value a member, and D1 takes 100 bound values a statement |
| `MATCH` against `itemRowSearch`, as a `rowid IN (…)` filter and as an `EXISTS` for each phrase | `itemPageReads` | Drizzle has neither the FTS5 table nor `MATCH` |
| A text that matches any of several patterns, `EXISTS (SELECT 1 FROM json_each(?) WHERE name LIKE value … OR …)` | `itemPageReads` (`anyLike`, the search's text alternatives) | Drizzle has no table-valued function, and the patterns travel as one bound value under `D1BoundValuesLimit` |

## The steps that build the checks

| Rules | Step of [goals/drizzle](../../goals/drizzle/PLAN.md) |
| --- | --- |
| TB-1 | 1, and 3 for the exact pins and the pairs (`config-sync:check`) |
| TB-13 | 2 |
| TB-2, TB-3, TB-4 | 3 |
| TB-15, TB-16 | 4 |
| TB-8, TB-9, TB-10 | 5, then 15 |
| TB-17 | 6, 9 and 12 |
| TB-5, TB-6, TB-12 | 8 |
| TB-11 | 10 and 11 |
| TB-14 | 12 |
| TB-7 | 15 |
| TB-18 | 14 and 16 |
