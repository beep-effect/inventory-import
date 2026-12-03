---
type: History
title: "Step 5: the check helper"
description: What step 5 of goals/drizzle built on 2026-12-03 - the check helper @beep/d1/DrizzleCheck and its rule as data @beep/d1/CheckRule, why it sits in the driver, what it derives from a schema and what it leaves out, the tests fast and on local D1, the upstream note for beep-effect, and what was not checked.
from: goals/drizzle
---

# Step 5, 2026-12-03: the check helper

Built on step 4 (`drizzle/step-4-driver`, PR #827, not yet in main). Nothing of a later step: no product table, no
migration, no `drizzle.config.ts`.

## Where it lives, and why

`packages/drivers/d1`, beside `DrizzleColumn`. The row allowed "`packages/drivers/d1` or a foundation package, as step
3's boundaries allow". Step 3's law (TB-4) lets only `@beep/d1`, `@beep/better-auth`, the hosts and the apps declare
`drizzle-orm`; a foundation package may not, and the helper builds Drizzle's `check()` and `sql`. A host's table
already imports `@beep/d1/DrizzleColumn`, so it imports `@beep/d1/DrizzleCheck` the same way, and nothing in the
dependency rules changes.

## What was built

- **`@beep/d1/CheckRule`** (`src/CheckRule.schema.ts`), the schema first: `StoredType` (a `LiteralKit` of `text`,
  `integer`, `real`), `CheckLiteral`, `Bound`, `ValueRule` (one kind of value: its types, and an optional list,
  range and length) and `ColumnRule` (`nullable` and the kinds of value). In memory only; no service.
- **`@beep/d1/DrizzleCheck`** (`src/DrizzleCheck.rules.ts`), pure functions over it:
  - `checkName({ table, column, rule })`: the name, `<table>_<column>_<rule>`, each part a string literal that the
    type `CheckSegment` checks (a letter, then letters and digits). It writes what `CheckName` of step 4 encodes, so
    `D1CheckRefused` names a refused helper-built check with the same parts. `CheckName`'s decoder is now exported
    as `checkNameOf` from `@beep/d1/D1Check`, the one reader both the driver and `misnamedChecks` use.
  - `misnamedChecks(table)`: the checks of a table whose name is not a `CheckName`, names another table, or a column
    the table does not have.
  - `ruleOf(schema)`: the `ColumnRule` of a schema's encoded side, filters read by their `representation` id.
  - `typeGuard`, `literalsIn`, `range`, `lengthWithin`: each helper on its own, as SQL.
  - `holds({ column, rule })`, `derived({ column, schema })`, `allOf(rules)` and `derivedCheck({ name, column,
    schema })` (zero or one `CheckBuilder`, spread into a table's list).
- **Decisions taken inside the binding ones, none a product question:**
  - A schema the reader cannot read (an object, a `bigint`, a union with such a member) derives nothing rather than
    a partial check, because a member left out would make the check stricter than the schema. Nothing throws (the
    no-throw law); `derivedCheck` gives no check, and the table's own test is what notices.
  - A length: the schema counts UTF-16 code units and SQLite cannot. The fewest is held by bytes
    (`length(CAST(col AS BLOB)) >= n`), the most by characters (`length(col) <= n`); exact for ASCII without NUL,
    weaker beyond, never stricter. A fewest of one is `col <> ''`, exact.
  - A filter not read (pattern, `isFinite`, `isMultipleOf`, code points) is left out: that rule is hand-written with
    its property twin, as TB-8 says.
  - Literals are written into the SQL text, never bound: drizzle-kit writes a check's SQL as the dialect renders it,
    so a bound value would reach the migration as `?`.
  - The rule's list of known filters is an `effect/HashMap` keyed by the representation id.

## Tests

- `test/CheckRule.property.test.ts`: every schema of `CheckRule` generates only valid values; `ColumnRule` and
  `Bound` round-trip.
- `test/DrizzleCheck.test.ts` (fast): the name (and five forms that do not compile, by `@ts-expect-error`); a
  property that the name is `CheckName`'s encoding and that `refusedCheck` reads it back; `misnamedChecks`; the SQL
  text derived from sixteen schemas, what four derive nothing; each helper alone; no bound value; the fixture's
  `CREATE TABLE` with the quoted column.
- `test/DrizzleCheck.slow.test.ts` (local workerd): the fixture tables (`test/fixtures/Helped.ts`) made with the
  `CREATE TABLE` drizzle-kit's convertor writes (with `IF NOT EXISTS`), then a property of 60 runs for each helper,
  writing generated values through `D1.run`: a `LiteralKit` with a quote and a break-out literal; an integer range;
  an `Option` stored as NULL in a column named `order`; a range of reals with an open end; a length over printable
  ASCII (exact) and over any code points, lone surrogates and NUL included (every value the schema takes is taken);
  a bit; Better Auth's `date` column with `D1Instant` (every instant and NULL taken, every number refused); a column
  named `we"ird` with literals `a'b` and `''`. Each refusal died with `D1CheckRefused` naming the helper's check. The
  break-out literal is stored as itself and the table is still there; a Drizzle-built batch refused by a helper-built
  check dies with its name and writes nothing.
- The properties were seen to fail: with `>=` changed to `>` in the helper, the integer range and the `Option`
  properties failed, and passed again once it was put back.

## The upstream note

`docs/upstream-drizzle-check-helper.md`, listed in `docs/index.md`. Not sent: sending it is Benjamin's.

## Checks run

`@beep/d1` fast (108 tests, 7 files) and slow (33 tests, 3 files: the 11 of this step and step 4's 22), its
type-check (`tsrs`, both profiles) and lint, `bun run docs:check` and `bun run check:changed` (96 of 96 tasks; a
first run refused a union of letters written as a type alias, a mutable rest in a written-out `Encoded`, inline type
imports, the order of imports and the format, each fixed). No full `bun run check`: no lockfile or root
configuration changed.

## Not checked

- Any of it on a deployed D1; local workerd only.
- drizzle-kit itself writing these checks: no workspace installs drizzle-kit until step 8, so the `CREATE TABLE` is
  written by the fixture after drizzle-kit's convertor and its `sqlToQuery(value, 'indexes')`, read from
  `~/YeeBois/references/drizzle-orm` at `v1.0.0-rc.6`, not run.
- The messy sample through Confirm: no code the app runs changed (nothing imports the new entries yet).

## After review, 2026-12-03

Four findings from the reviewers, each checked before it was fixed.

- **A list of several types took a text the schema refuses.** `S.Literals(["a", 1])` wrote
  `typeof(col) IN ('text', 'integer') AND col IN ('a', 1)`, and on a TEXT column SQLite compares in the column's
  affinity, so the text `'1'` matched. A list is now one branch per stored type, each its guard and its own literals;
  a list of one type is written as before. Fast test: the SQL of a mixed list; slow test: a list of `"a"` and `1` on
  a TEXT and on a BLOB column, the text `'1'` refused on both, by property and by one write.
- **An integer on a REAL column refused every value.** D1 binds every number as a real; an INTEGER or NUMERIC column
  stores a whole real as an integer, a REAL column keeps it a real, so `typeof(col) = 'integer'` refused all of them.
  The guard now reads the column's affinity (`affinityOf`, SQLite's rules on `getSQLType()`, the affinities a
  `LiteralKit` in `@beep/d1/CheckRule`): on a REAL column an integer is `typeof(col) = 'real' AND col = CAST(col AS
  INTEGER)`, on a BLOB column `IN ('integer', 'real')` and whole; a list of integers keeps its `IN` and drops the
  `CAST`, since the list holds it whole. Fast test for each pair; slow property: an integer range on a REAL column
  takes exactly its whole numbers.
- **Not changed: the other pairs a reviewer named** (a number schema on a TEXT column, a list of digit texts on an
  INTEGER one). There the affinity turns the value into another type, so the stored value reads back as a value its
  schema refuses; a guard refusing the write is truer than one that takes it, and Better Auth's `date` column
  (NUMERIC, `D1Instant` texts) depends on the text guard holding there. The guard's comment and TB-9 say so.
- **A check could be built with a name the driver cannot read.** `derivedCheck`'s `name` was `CheckName.Encoded`
  (any `${string}_${string}_${string}`). It is now `N & WrittenCheckName<N>`: three parts, each a `CheckSegment`, all
  written out. Fast test: a hyphen, four parts, empty parts, a leading digit and a name held in a `string` each fail
  to compile (`@ts-expect-error`).

The new slow tests were seen to fail with each fix taken out (the REAL-column property, both mixed-list properties
and the single write), and pass with it.
