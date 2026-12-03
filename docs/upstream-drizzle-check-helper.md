---
type: Upstream Note
title: "For beep-effect: what the inventory app's check helper could give @beep/effect-drizzle"
description: The note to send to beep-effect about the small Drizzle check helper built here in goals/drizzle step 5 - what it derives from a column's schema, how it names and quotes a check, what it leaves out and why, how it was tested on D1, and what @beep/effect-drizzle would need before this repository could use it instead. Not sent; sending it is Benjamin's.
tags: [database, upstream]
---

# For beep-effect: what the inventory app's check helper could give `@beep/effect-drizzle`

**Not sent.** Sending it is Benjamin's (goals/drizzle, step 5). This repository chose a small helper of its own over
vendoring `@beep/effect-drizzle/sqlite`, so that beep-effect's package can replace it later
(explorations/ideal-architecture/decisions/2026-12-03-the-check-helper-is-thin-and-local.md). This note says what was
built here that the package does not do today, as read in beep-effect at `b6a41e356fb` (2026-12-03), and what the
package would need for that swap.

## What `@beep/effect-drizzle/sqlite` does today, for checks

- It derives one kind of check: an enum column's values, `<table>_<snake_case column>_enum_check`, as
  `column in ('a', 'b')` with each `'` doubled (`enumChecks` in `src/sqlite/table.ts`).
- Any other check is written by hand through `Table.check(name)(sql)` or `Table.unsafeCheckSql`, its name held to
  SQLite's rules by `assertSqlName`.
- Column names are snake_case by default (`snakeCase(key)`), and the package pins `drizzle-orm` `1.0.0-rc.5`.

## What the helper here does

The helper is `@beep/d1/DrizzleCheck` (`packages/drivers/d1/src/DrizzleCheck.rules.ts`), with its rule as data in
`@beep/d1/CheckRule`, on `drizzle-orm` `1.0.0-rc.6`. About 600 lines with their comments.

1. **It reads the rule from the column's schema, on its encoded side.** `ruleOf(schema)` walks
   `SchemaAST.toEncoded(schema.ast)` and reads each filter by its `representation` annotation (Effect's own record of
   what a filter checks: `effect/schema/isInt`, `isGreaterThan`, `isGreaterThanOrEqualTo`, `isLessThan`,
   `isLessThanOrEqualTo`, `isBetween` with its exclusive ends, `isMinLength`, `isMaxLength`, `isBetweenLength`).
   Literals (any `S.Literals`, so a `LiteralKit`), booleans, enums, template literals, `null` and unions are read too.
   The encoded side matters: an `S.OptionFromNullOr(S.Int)` is stored as an integer or NULL, `S.BooleanFromBit` as
   0 or 1, `S.fromJsonString(...)` as text.
2. **Every check carries a type guard.** SQLite does not type a column (`count >= 0` takes `'abc'` and `21.5`), and
   Drizzle cannot declare a STRICT table, so each derived check starts with `typeof(col) = 'integer'` (for `isInt`),
   `'text'`, or `IN ('integer', 'real')`. On a TEXT column the guard holds only NULL out, since SQLite stores a bound
   number as text first; on a NUMERIC column (Better Auth's `date`) it holds numbers out too.
3. **A union is a choice, and NULL is its own branch.** `"col" IS NULL OR (typeof("col") = 'integer' AND "col" >= 1)`.
   A list of literals among the members is made one list; a member that cannot be read makes the whole column
   underivable, because leaving a member out would make the check stricter than the schema.
4. **Never stricter than the schema.** A filter the helper does not read (a pattern, `isFinite`, `isMultipleOf`, a
   count of code points) is left out, so the check says less. A length counts UTF-16 code units, which SQLite cannot
   count: `length()` counts characters, and only up to the first NUL. So the fewest is held by the text's UTF-8 bytes
   (`length(CAST(col AS BLOB)) >= n`; a text has at least as many bytes as code units) and the most by its characters
   (`length(col) <= n`); both are exact for ASCII text without NUL. At least one is `col <> ''`, exact everywhere.
5. **The SQL holds no bound value.** drizzle-kit writes a check's SQL into the migration as `dialect.sqlToQuery(value,
   'indexes')` gives it, so a bound value would be written as `?`. Every literal is SQL text (`'` doubled, a boolean
   as 1 or 0, a number as JavaScript writes it); only the column goes through Drizzle, quoted as SQLite quotes a name.
6. **Names in camelCase, typed.** `checkName({ table, column, rule })` writes `<table>_<column>_<rule>`; each part is
   a string literal the type checks (a letter, then letters and digits), so `item-x`, `1uom`, `is_known` or a
   `string` does not compile. That is the form this repository's driver reads back out of D1's
   `CHECK constraint failed: <name>` to die with a named defect (`D1CheckRefused`), and the stored columns here are
   camelCase. `misnamedChecks(table)` lists a table's checks whose name does not read back as its own table and
   column.
7. **It throws nothing.** A schema it cannot read gives `None` (`ruleOf`) or no check (`derivedCheck`, spread into the
   table's list), and the table's own test finds the column unchecked.

## How it was tested

- `packages/drivers/d1/test/DrizzleCheck.test.ts`: the SQL text for each kind of schema, what is left out, the
  quoting of `it's`, `''`, `'); DROP TABLE helpedUnit; --` and a column named `we"ird`, and a property that the name
  is what `CheckName` encodes.
- `packages/drivers/d1/test/DrizzleCheck.slow.test.ts`, on local workerd (wrangler's platform proxy): tables made with
  the `CREATE TABLE` drizzle-kit writes, then a property for each helper writing generated values: each check took
  exactly what its schema took (a length over printable ASCII; over text of any code points, every text the schema
  took), and each refusal died with the helper's name. Not run on a deployed D1.

## What `@beep/effect-drizzle` would need for this repository to use it instead

- Column names as written (no casing transform) and check names of the `<table>_<column>_<rule>` form, or a way to
  give both.
- `drizzle-orm` `1.0.0-rc.6`, the version this repository pins.
- Checks derived from a field's encoded schema beyond enums: the type guard, ranges, lengths and the NULL branch,
  never stricter than the schema.
- A table written beside its row schema, not derived from a model class: here the schema stays the source and the
  table is written by hand next to it (decision 2026-12-03, the-schema-is-the-source-the-table-sits-beside-it).
