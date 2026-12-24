/**
 * Tables whose checks the check helper (`@beep/d1/DrizzleCheck`) derives from their columns' schemas, one helper's
 * work a table, and the `CREATE TABLE` drizzle-kit would write for each (its convertor's form, with `IF NOT EXISTS` so
 * every test can make them again). No drizzle-kit runs here yet; the check's SQL is
 * written as drizzle-kit writes it, through the SQLite dialect with no table before a column.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { SQLiteTable } from "drizzle-orm/sqlite-core"
import { SQLiteDialect, blob, getTableConfig, integer, numeric, real, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { D1Instant } from "@beep/d1/D1Instant"
import { checkName, derivedCheck } from "@beep/d1/DrizzleCheck"
import { date } from "@beep/d1/DrizzleColumn"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../src/internal/identity.ts"

/**
 * A unit the fixture table knows, two of them awkward to quote
 *
 * @see {@link Unit.Encoded} for the permitted unit literals, including quoted text
 */
// literal-case: raw unit codes and SQL quoting specimens for the D1 round-trip.
export const Unit = LiteralKit(["EA", "BX", "it's", "'); DROP TABLE helpedUnit; --"]).pipe(
  $I.annotate("HelpedUnit", { description: "A unit the fixture table knows, two of them awkward to quote" })
)

/** The decoded value of `Unit`. */
export type Unit = typeof Unit.Type

/** `Unit` as it is stored. */
export declare namespace Unit {
  /**
   * The input representation of `Unit`.
   *
   * @see {@link Unit} for the schema that checks the permitted unit literals, including quoted text
   * @category models
   */
  export type Encoded = "EA" | "BX" | "it's" | "'); DROP TABLE helpedUnit; --"
}

/**
 * A count from 0 to 1000
 *
 * @see {@link Count.Encoded} for the count supplied as a number
 */
export const Count = S.Int.check(S.isBetween({ minimum: 0, maximum: 1000 })).pipe(
  $I.annotate("HelpedCount", { description: "A count from 0 to 1000" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The decoded value of `Count`. */
export type Count = typeof Count.Type

/** `Count` as it is stored. */
export declare namespace Count {
  /**
   * The input representation of `Count`.
   *
   * @see {@link Count} for the schema that checks the count supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A position from 1, or none
 *
 * **Details**
 *
 * The column name `order` must be quoted in SQL.
 *
 * @see {@link Position.Encoded} for the `number | null` input
 */
export const Position = S.OptionFromNullOr(S.Int.check(S.isGreaterThanOrEqualTo(1))).pipe(
  $I.annotate("HelpedPosition", { description: "A position from 1, or none" })
)

/** The decoded value of `Position`. */
export type Position = typeof Position.Type

/** `Position` as it is stored. */
export declare namespace Position {
  /**
   * The input representation of `Position`.
   *
   * @see {@link Position} for the schema that checks the `number | null` input
   * @category models
   */
  export type Encoded = number | null
}

/**
 * A ratio above 0.5, at most 2.5
 *
 * @see {@link Ratio.Encoded} for the ratio supplied as a number
 */
export const Ratio = S.Finite.check(S.isGreaterThan(0.5), S.isLessThanOrEqualTo(2.5)).pipe(
  $I.annotate("HelpedRatio", { description: "A ratio above 0.5, at most 2.5" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The decoded value of `Ratio`. */
export type Ratio = typeof Ratio.Type

/** `Ratio` as it is stored. */
export declare namespace Ratio {
  /**
   * The input representation of `Ratio`.
   *
   * @see {@link Ratio} for the schema that checks the ratio supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A label of 2 to 5 UTF-16 code units
 *
 * @see {@link Label.Encoded} for the label supplied as a string
 */
export const Label = S.String.check(S.isBetweenLength(2, 5)).pipe(
  $I.annotate("HelpedLabel", { description: "A label of 2 to 5 UTF-16 code units" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The decoded value of `Label`. */
export type Label = typeof Label.Type

/** `Label` as it is stored. */
export declare namespace Label {
  /**
   * The input representation of `Label`.
   *
   * @see {@link Label} for the schema that checks the label supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A flag stored as 0 or 1
 *
 * @see {@link Flag.Encoded} for the `0 | 1` input
 */
export const Flag = S.BooleanFromBit.pipe($I.annotate("HelpedFlag", { description: "A flag stored as 0 or 1" }))

/**
 * Literals with single quotes in them
 *
 * **Details**
 *
 * The column name also contains a double quote.
 *
 * @see {@link Quoted.Encoded} for the two strings containing single quotes
 */
// literal-case: raw text used to check SQLite quote handling.
export const Quoted = LiteralKit(["a'b", "''"]).pipe(
  $I.annotate("HelpedQuoted", { description: "Literals with single quotes in them" })
)

/** The decoded value of `Quoted`. */
export type Quoted = typeof Quoted.Type

/** `Quoted` as it is stored. */
export declare namespace Quoted {
  /**
   * The input representation of `Quoted`.
   *
   * @see {@link Quoted} for the schema that checks the two strings containing single quotes
   * @category models
   */
  export type Encoded = "a'b" | "''"
}

/** The decoded value of `Flag`. */
export type Flag = typeof Flag.Type

/** `Flag` as it is stored. */
export declare namespace Flag {
  /**
   * The input representation of `Flag`.
   *
   * @see {@link Flag} for the schema that checks the `0 | 1` input
   * @category models
   */
  export type Encoded = 0 | 1
}

/**
 * A whole number from -1000 to 1000
 *
 * **Details**
 *
 * The REAL column stores the value as a real number while the schema requires an integer.
 *
 * @see {@link Whole.Encoded} for the whole supplied as a number
 */
export const Whole = S.Int.check(S.isBetween({ minimum: -1000, maximum: 1000 })).pipe(
  $I.annotate("HelpedWhole", { description: "A whole number from -1000 to 1000" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The decoded value of `Whole`. */
export type Whole = typeof Whole.Type

/** `Whole` as it is stored. */
export declare namespace Whole {
  /**
   * The input representation of `Whole`.
   *
   * @see {@link Whole} for the schema that checks the whole supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * The text a or the number 1
 *
 * **Details**
 *
 * The number 1 is allowed. The string "1" is excluded.
 *
 * @see {@link Mixed.Encoded} for the string and numeric alternatives
 */
// literal-case: the text constant distinguished from a number in the SQLite fixture.
export const Mixed = LiteralKit(["a", 1]).pipe(
  $I.annotate("HelpedMixed", { description: "The text a or the number 1" })
)

/** The decoded value of `Mixed`. */
export type Mixed = typeof Mixed.Type

/** `Mixed` as it is stored. */
export declare namespace Mixed {
  /**
   * The input representation of `Mixed`.
   *
   * @see {@link Mixed} for the schema that checks the string and numeric alternatives
   * @category models
   */
  export type Encoded = "a" | 1
}

/**
 * 1e21, -2^63, 2^62 or 2
 *
 * **Details**
 *
 * Whole numbers beyond JavaScript's safe integers: 2^62 within SQLite's 64-bit integers, which JavaScript
 * writes with its last digits rounded, and 1e21 and -2^63 beyond them, which SQLite stores as reals.
 *
 * @see {@link Huge.Encoded} for the large numeric literals
 */
export const Huge = LiteralKit([1e21, -9223372036854775808, 4611686018427387904, 2]).pipe(
  $I.annotate("HelpedHuge", { description: "1e21, -2^63, 2^62 or 2" })
)

/** The decoded value of `Huge`. */
export type Huge = typeof Huge.Type

/** `Huge` as it is stored. */
export declare namespace Huge {
  /**
   * The input representation of `Huge`.
   *
   * @see {@link Huge} for the schema that checks the large numeric literals
   * @category models
   */
  export type Encoded = 1e21 | -9223372036854775808 | 4611686018427387904 | 2
}

/**
 * A number of at least 2^62
 *
 * **Details**
 *
 * JavaScript rounds the last digits when printing the lower bound.
 *
 * @see {@link Far.Encoded} for the numeric input before the lower bound is checked
 */
export const Far = S.Finite.check(S.isGreaterThanOrEqualTo(4611686018427387904)).pipe(
  $I.annotate("HelpedFar", { description: "A number of at least 2^62" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The decoded value of `Far`. */
export type Far = typeof Far.Type

/** `Far` as it is stored. */
export declare namespace Far {
  /**
   * The input representation of `Far`.
   *
   * @see {@link Far} for the schema that requires a number of at least 2^62
   * @category models
   */
  export type Encoded = number
}

/** A list of literals: `uom IN (…)` with its type guard. */
export const helpedUnit = sqliteTable("helpedUnit", { uom: text("uom").notNull() }, (t) => [
  ...derivedCheck({
    name: checkName({ table: "helpedUnit", column: "uom", rule: "known" }),
    column: t.uom,
    schema: Unit
  })
])

/** An integer range, and a nullable one in a column named `order`. */
export const helpedCount = sqliteTable(
  "helpedCount",
  { count: integer("count").notNull(), order: integer("order") },
  (t) => [
    ...derivedCheck({
      name: checkName({ table: "helpedCount", column: "count", rule: "count" }),
      column: t.count,
      schema: Count
    }),
    ...derivedCheck({
      name: checkName({ table: "helpedCount", column: "order", rule: "position" }),
      column: t.order,
      schema: Position
    })
  ]
)

/** A range of reals, one end left out. */
export const helpedRatio = sqliteTable("helpedRatio", { ratio: real("ratio").notNull() }, (t) => [
  ...derivedCheck({
    name: checkName({ table: "helpedRatio", column: "ratio", rule: "range" }),
    column: t.ratio,
    schema: Ratio
  })
])

/** A length. */
export const helpedLabel = sqliteTable("helpedLabel", { label: text("label").notNull() }, (t) => [
  ...derivedCheck({
    name: checkName({ table: "helpedLabel", column: "label", rule: "length" }),
    column: t.label,
    schema: Label
  })
])

/** A flag, and Better Auth's `date` column with D1Instant's type guard (a column of NUMERIC affinity). */
export const helpedFlag = sqliteTable("helpedFlag", { flag: integer("flag").notNull(), at: date("at") }, (t) => [
  ...derivedCheck({
    name: checkName({ table: "helpedFlag", column: "flag", rule: "known" }),
    column: t.flag,
    schema: Flag
  }),
  ...derivedCheck({
    name: checkName({ table: "helpedFlag", column: "at", rule: "moment" }),
    column: t.at,
    schema: S.OptionFromNullOr(D1Instant)
  })
])

/** A column whose name needs quoting, with literals that need it too. Its check names a column it does not have. */
export const helpedQuoted = sqliteTable("helpedQuoted", { odd: text('we"ird').notNull() }, (t) => [
  ...derivedCheck({
    name: checkName({ table: "helpedQuoted", column: "weird", rule: "known" }),
    column: t.odd,
    schema: Quoted
  })
])

/**
 * An integer on a REAL column, and a list of a text and a number on a TEXT column and on a BLOB one (which keeps a
 * value as bound, so the number 1 can be stored there).
 */
export const helpedReal = sqliteTable(
  "helpedReal",
  { whole: real("whole").notNull(), mixed: text("mixed").notNull(), raw: blob("raw").notNull() },
  (t) => [
    ...derivedCheck({
      name: checkName({ table: "helpedReal", column: "whole", rule: "count" }),
      column: t.whole,
      schema: Whole
    }),
    ...derivedCheck({
      name: checkName({ table: "helpedReal", column: "mixed", rule: "known" }),
      column: t.mixed,
      schema: Mixed
    }),
    ...derivedCheck({
      name: checkName({ table: "helpedReal", column: "raw", rule: "known" }),
      column: t.raw,
      schema: Mixed
    })
  ]
)

/** `Huge` on an INTEGER column and on a NUMERIC one, and `Far` on an INTEGER column. */
export const helpedHuge = sqliteTable(
  "helpedHuge",
  { big: integer("big").notNull(), amount: numeric("amount").notNull(), far: integer("far").notNull() },
  (t) => [
    ...derivedCheck({
      name: checkName({ table: "helpedHuge", column: "big", rule: "known" }),
      column: t.big,
      schema: Huge
    }),
    ...derivedCheck({
      name: checkName({ table: "helpedHuge", column: "amount", rule: "known" }),
      column: t.amount,
      schema: Huge
    }),
    ...derivedCheck({
      name: checkName({ table: "helpedHuge", column: "far", rule: "range" }),
      column: t.far,
      schema: Far
    })
  ]
)

/** Every table of the fixture. */
export const helpedTables: ReadonlyArray<SQLiteTable> = [
  helpedUnit,
  helpedCount,
  helpedRatio,
  helpedLabel,
  helpedFlag,
  helpedQuoted,
  helpedReal,
  helpedHuge
]

const dialect = new SQLiteDialect()

/** A check's SQL as drizzle-kit writes it into a migration: through the dialect, no table before a column. */
export const checkSql = (table: SQLiteTable): ReadonlyArray<{ readonly name: string; readonly value: string }> => {
  const { name, checks } = getTableConfig(table)
  return A.map(checks, (built) => ({
    name: built.name,
    value: Str.replaceAll(`"${name}".`, "")(dialect.sqlToQuery(built.value, "indexes").sql)
  }))
}

/** The `CREATE TABLE` drizzle-kit writes for a table of these columns and checks, made idempotent. */
export const createTable = (table: SQLiteTable): string => {
  const { name, columns } = getTableConfig(table)
  const lines = A.appendAll(
    A.map(columns, (column) => `\t\`${column.name}\` ${column.getSQLType()}${column.notNull ? " NOT NULL" : ""}`),
    A.map(checkSql(table), (built) => `\tCONSTRAINT "${built.name}" CHECK(${built.value})`)
  )
  return `CREATE TABLE IF NOT EXISTS \`${name}\` (\n${A.join(lines, ",\n")}\n);`
}
