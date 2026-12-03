/**
 * The check helper without a database: the name it writes is the one the driver reads back (`CheckName`), and a name
 * of another form does not compile; the rule it reads from each kind of schema; the SQL text it writes for each, as
 * drizzle-kit writes it into a migration, with every literal and column name quoted; and what it leaves out.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { sql } from "drizzle-orm"
import { SQLiteDialect, blob, check, integer, numeric, real, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { Bound, ColumnRule, ValueRule } from "@beep/d1/CheckRule"
import { CheckName, CheckParts, checkNameOf, refusedCheck } from "@beep/d1/D1Check"
import { D1Instant } from "@beep/d1/D1Instant"
import {
  affinityOf,
  allOf,
  checkName,
  derived,
  derivedCheck,
  holds,
  lengthWithin,
  literalsIn,
  misnamedChecks,
  range,
  ruleOf,
  typeGuard
} from "@beep/d1/DrizzleCheck"
import { date } from "@beep/d1/DrizzleColumn"
import { LiteralKit } from "@beep/schema/LiteralKit"

import {
  Count,
  Label,
  Position,
  Quoted,
  Ratio,
  Unit,
  checkSql,
  createTable,
  helpedQuoted,
  helpedTables
} from "./fixtures/Helped.ts"

const dialect = new SQLiteDialect()

/** SQL as drizzle-kit writes a check's into a migration: no table before a column. */
const text_ = (written: ReturnType<typeof sql>): string => dialect.sqlToQuery(written, "indexes").sql

const t = sqliteTable("sample", {
  uom: text("uom").notNull(),
  count: integer("count"),
  order: text("order"),
  odd: text('we"ird'),
  ratio: real("ratio"),
  raw: blob("raw"),
  amount: numeric("amount"),
  at: date("at")
})

/** The SQL a schema derives on a column, if any. */
const on = (column: (typeof t)["_"]["columns"][keyof (typeof t)["_"]["columns"]]) => (schema: S.Top) =>
  O.map(derived({ column, schema }), text_)

describe("checkName", () => {
  it("writes <table>_<column>_<rule>, the name CheckName reads into the same parts", () => {
    const name = checkName({ table: "item", column: "quantityOnHand", rule: "count" })
    expect(name).toBe("item_quantityOnHand_count")
    expect(checkNameOf(name)).toEqual(
      O.some(CheckParts.make({ table: "item", column: "quantityOnHand", rule: "count" }))
    )
  })

  it("does not compile a part of another form, or one held in a string", () => {
    const held: string = "item"
    // @ts-expect-error a hyphen
    checkName({ table: "item-x", column: "uom", rule: "known" })
    // @ts-expect-error a leading digit
    checkName({ table: "item", column: "1uom", rule: "known" })
    // @ts-expect-error an underscore would make four parts
    checkName({ table: "item", column: "uom", rule: "is_known" })
    // @ts-expect-error empty
    checkName({ table: "item", column: "", rule: "known" })
    // @ts-expect-error not written out
    checkName({ table: held, column: "uom", rule: "known" })
  })

  it("does not compile a check built with a name of another form, or one held in a string", () => {
    const held: string = "sample_uom_known"
    // @ts-expect-error a hyphen
    derivedCheck({ name: "item-x_uom_known", column: t.uom, schema: Unit })
    // @ts-expect-error four parts
    derivedCheck({ name: "sample_uom_is_known", column: t.uom, schema: Unit })
    // @ts-expect-error empty parts
    derivedCheck({ name: "__", column: t.uom, schema: Unit })
    // @ts-expect-error a leading digit
    derivedCheck({ name: "sample_1uom_known", column: t.uom, schema: Unit })
    // @ts-expect-error not written out
    derivedCheck({ name: held, column: t.uom, schema: Unit })
    expect(derivedCheck({ name: "sample_uom_known", column: t.uom, schema: Unit })).toHaveLength(1)
  })

  it.effect.prop(
    "writes each name as CheckName encodes its parts, so the driver reads back what the helper wrote",
    [Arbitrary.schema(CheckParts)],
    Effect.fnUntraced(function* ([parts]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(CheckName)(parts)
      expect(encoded).toBe(`${parts.table}_${parts.column}_${parts.rule}`)
      expect(refusedCheck({ message: `D1_ERROR: CHECK constraint failed: ${encoded}: SQLITE_CONSTRAINT` })).toEqual(
        O.some(parts)
      )
    })
  )

  it("reads a refusal of a helper-built check as that check", () => {
    const name = checkName({ table: "helpedUnit", column: "uom", rule: "known" })
    expect(refusedCheck({ message: `CHECK constraint failed: ${name}: SQLITE_CONSTRAINT` })).toEqual(
      O.some(CheckParts.make({ table: "helpedUnit", column: "uom", rule: "known" }))
    )
  })
})

describe("misnamedChecks", () => {
  it("refuses a repeated check name", () => {
    const table = sqliteTable("sample", { uom: text("uom") }, (t) => [
      check("sample_uom_known", sql`${t.uom} IS NOT NULL`),
      check("sample_uom_known", sql`${t.uom} != ''`)
    ])
    expect(misnamedChecks(table)).toContain("sample_uom_known")
  })

  it("refuses a name whose column occurs only as a literal or comment", () => {
    const table = sqliteTable("sample", { sku: text("sku"), uom: text("uom") }, (t) => [
      check("sample_sku_known", sql`${t.uom} != 'sku' /* sku */`)
    ])
    expect(misnamedChecks(table)).toEqual(["sample_sku_known"])
  })

  it("lists a check whose name is not ours, names another table, or a column the table does not have", () => {
    const table = sqliteTable("sample", { uom: text("uom").notNull() }, (c) => [
      ...derivedCheck({
        name: checkName({ table: "sample", column: "uom", rule: "known" }),
        column: c.uom,
        schema: Unit
      }),
      ...derivedCheck({
        name: checkName({ table: "other", column: "uom", rule: "known" }),
        column: c.uom,
        schema: Unit
      }),
      ...derivedCheck({
        name: checkName({ table: "sample", column: "unit", rule: "known" }),
        column: c.uom,
        schema: Unit
      })
    ])
    expect(misnamedChecks(table)).toEqual(["other_uom_known", "sample_unit_known"])
  })

  it("finds the fixture's tables named as their own, but the one whose column name cannot be a name's part", () => {
    expect(A.flatMap(helpedTables, misnamedChecks)).toEqual(["helpedQuoted_weird_known"])
    expect(misnamedChecks(helpedQuoted)).toEqual(["helpedQuoted_weird_known"])
  })
})

describe("ruleOf and the SQL it writes", () => {
  it.each([
    [
      "a LiteralKit: its type guard and its list",
      t.uom,
      Unit,
      `typeof("uom") = 'text' AND "uom" IN ('EA', 'BX', 'it''s', '''); DROP TABLE helpedUnit; --')`
    ],
    ["an integer range", t.count, Count, `typeof("count") = 'integer' AND "count" >= 0 AND "count" <= 1000`],
    [
      "an Option stored as NULL: the NULL branch",
      t.count,
      Position,
      `"count" IS NULL OR (typeof("count") = 'integer' AND "count" >= 1)`
    ],
    [
      "a range of reals, one end left out",
      t.count,
      Ratio,
      `typeof("count") IN ('integer', 'real') AND "count" > 0.5 AND "count" <= 2.5`
    ],
    ["a length", t.uom, Label, `typeof("uom") = 'text' AND length(CAST("uom" AS BLOB)) >= 2 AND length("uom") <= 5`],
    ["not empty, exactly", t.uom, S.NonEmptyString, `typeof("uom") = 'text' AND "uom" <> ''`],
    ["a bit", t.count, S.BooleanFromBit, `typeof("count") = 'integer' AND "count" IN (0, 1)`],
    ["a boolean, stored as 1 or 0", t.count, S.Boolean, `typeof("count") = 'integer' AND "count" IN (0, 1)`],
    [
      "a column whose name needs quoting",
      t.odd,
      Quoted,
      `typeof("we""ird") = 'text' AND "we""ird" IN ('a''b', '''''')`
    ],
    ["a word of SQL as a column", t.order, S.String, `typeof("order") = 'text'`],
    [
      "a JSON text: text, its contents unread",
      t.order,
      S.fromJsonString(S.Struct({ a: S.Finite })),
      `typeof("order") = 'text'`
    ],
    [
      "a pattern: the guard alone, the pattern written by hand",
      t.order,
      S.String.check(S.isPattern(/^[A-Z]{3}$/)),
      `typeof("order") = 'text'`
    ],
    ["D1Instant: text, its form written by hand", t.order, D1Instant, `typeof("order") = 'text'`],
    [
      "negative and fractional ends",
      t.count,
      S.Finite.check(S.isBetween({ minimum: -2.5, maximum: 1e21, exclusiveMinimum: true })),
      `typeof("count") IN ('integer', 'real') AND "count" > -2.5 AND "count" <= 1e+21`
    ],
    [
      "the tighter of two ends",
      t.count,
      S.Int.check(S.isGreaterThanOrEqualTo(3), S.isGreaterThan(3), S.isLessThan(9), S.isLessThanOrEqualTo(20)),
      `typeof("count") = 'integer' AND "count" > 3 AND "count" < 9`
    ],
    [
      "a union of literals and a length, with NULL",
      t.order,
      // literal-case: text inserted in the expected SQLite CHECK expression.
      S.NullOr(S.Union([S.Literal("a"), S.String.check(S.isMinLength(3)), S.Literal(2)])),
      `"order" IS NULL OR (typeof("order") = 'text' AND "order" IN ('a')) OR (typeof("order") = 'integer' AND "order" IN (2)) OR (typeof("order") = 'text' AND length(CAST("order" AS BLOB)) >= 3)`
    ],
    [
      "a list of text and numbers: each type with its own literals, so a text '1' is not the number 1",
      t.order,
      // literal-case: text constants in the expected SQLite CHECK expression.
      S.Literals(["a", 1, 2.5, "b"]),
      `(typeof("order") = 'text' AND "order" IN ('a', 'b')) OR (typeof("order") = 'integer' AND "order" IN (1)) OR (typeof("order") = 'real' AND "order" IN (2.5))`
    ],
    [
      "an integer on a REAL column: stored as a real, so a whole real",
      t.ratio,
      S.Int.check(S.isGreaterThanOrEqualTo(0)),
      `typeof("ratio") = 'real' AND "ratio" = CAST("ratio" AS INTEGER) AND "ratio" >= 0`
    ],
    [
      "a list of integers on a REAL column: the list holds it whole",
      t.ratio,
      LiteralKit([1, 2]),
      `typeof("ratio") = 'real' AND "ratio" IN (1, 2)`
    ],
    ["a bit on a REAL column", t.ratio, S.BooleanFromBit, `typeof("ratio") = 'real' AND "ratio" IN (0, 1)`],
    ["any number on a REAL column", t.ratio, S.Finite, `typeof("ratio") = 'real'`],
    [
      "an integer on a BLOB column: as bound, an integer or a whole real",
      t.raw,
      S.Int,
      `typeof("raw") IN ('integer', 'real') AND "raw" = CAST("raw" AS INTEGER)`
    ],
    ["an integer on a NUMERIC column, which stores it whole", t.amount, S.Int, `typeof("amount") = 'integer'`],
    [
      "a whole literal at 2^63 or beyond: a real, which no 64-bit integer holds",
      t.count,
      LiteralKit([1e21, -(2 ** 63), 2 ** 62, 2]),
      `(typeof("count") = 'real' AND "count" IN (1e+21, -9223372036854776000)) OR (typeof("count") = 'integer' AND "count" IN (4611686018427387904, 2))`
    ],
    [
      "an end beyond the safe integers, written with every digit",
      t.count,
      S.Finite.check(S.isGreaterThanOrEqualTo(2 ** 62)),
      `typeof("count") IN ('integer', 'real') AND "count" >= 4611686018427387904`
    ]
  ] as const)("%s", (_name, column, schema, expected) => {
    expect(on(column)(schema)).toEqual(O.some(expected))
  })

  it.each([
    ["an object", S.Struct({ a: S.String })],
    ["a bigint literal", S.Literal(1n)],
    ["a union with a member it cannot read", S.Union([S.String, S.Struct({ a: S.String })])],
    ["unknown", S.Unknown]
  ] as const)("derives nothing from %s: a member left out would make the check stricter", (_name, schema) => {
    expect(ruleOf(schema)).toEqual(O.none())
    expect(derivedCheck({ name: "sample_count_none", column: t.count, schema })).toEqual([])
  })

  it("reads a count as the rule it is", () => {
    expect(ruleOf(Count)).toEqual(
      O.some(
        ColumnRule.make({
          nullable: false,
          values: [
            ValueRule.make({
              types: ["integer"],
              oneOf: O.none(),
              minimum: O.some(Bound.make({ value: 0, exclusive: false })),
              maximum: O.some(Bound.make({ value: 1000, exclusive: false })),
              minLength: O.none(),
              maxLength: O.none()
            })
          ]
        })
      )
    )
  })
})

describe("the helpers one by one", () => {
  it("writes the type guard, a list, a range, a length, and rules that must all hold", () => {
    expect(text_(typeGuard({ column: t.count, types: ["integer"] }))).toBe(`typeof("count") = 'integer'`)
    expect(text_(typeGuard({ column: t.count, types: ["integer", "real", "integer"] }))).toBe(
      `typeof("count") IN ('integer', 'real')`
    )
    expect(text_(literalsIn({ column: t.uom, literals: ["it's", 3, 2.5, true, false, "it's"] }))).toBe(
      `"uom" IN ('it''s', 3, 2.5, 1, 0)`
    )
    expect(
      text_(
        range({
          column: t.count,
          minimum: O.some(Bound.make({ value: -1, exclusive: true })),
          maximum: O.none()
        })
      )
    ).toBe(`"count" > -1`)
    expect(text_(range({ column: t.count, minimum: O.none(), maximum: O.none() }))).toBe("1")
    expect(text_(lengthWithin({ column: t.uom, minLength: O.some(1), maxLength: O.some(40) }))).toBe(
      `"uom" <> '' AND length("uom") <= 40`
    )
    expect(text_(lengthWithin({ column: t.uom, minLength: O.some(0), maxLength: O.none() }))).toBe("1")
    expect(text_(allOf([typeGuard({ column: t.uom, types: ["text"] }), sql`${t.uom} GLOB '[A-Z]*'`]))).toBe(
      `(typeof("uom") = 'text') AND ("uom" GLOB '[A-Z]*')`
    )
    expect(text_(holds({ column: t.count, rule: ColumnRule.make({ nullable: true, values: [] }) }))).toBe(
      `"count" IS NULL`
    )
    expect(text_(holds({ column: t.count, rule: ColumnRule.make({ nullable: false, values: [] }) }))).toBe("0")
  })

  it("reads a column's affinity from its declared type, by SQLite's rules", () => {
    expect(A.map([t.count, t.uom, t.ratio, t.raw, t.amount, t.at], affinityOf)).toEqual([
      "integer",
      "text",
      "real",
      "blob",
      "numeric",
      "numeric"
    ])
    expect(text_(typeGuard({ column: t.ratio, types: ["integer"] }))).toBe(
      `typeof("ratio") = 'real' AND "ratio" = CAST("ratio" AS INTEGER)`
    )
  })

  it("names the check it derives, and binds no value: every literal is in the text", () => {
    const [built] = derivedCheck({
      name: checkName({ table: "sample", column: "uom", rule: "known" }),
      column: t.uom,
      schema: Unit
    })
    assertDefined(built)
    expect(built.name).toBe("sample_uom_known")
    expect(dialect.sqlToQuery(built.value, "indexes").params).toEqual([])
  })

  it("writes the fixture's tables as drizzle-kit would, the quoted column and literals included", () => {
    expect(checkSql(helpedQuoted)).toEqual([
      { name: "helpedQuoted_weird_known", value: `typeof("we""ird") = 'text' AND "we""ird" IN ('a''b', '''''')` }
    ])
    expect(createTable(helpedQuoted)).toBe(
      "CREATE TABLE IF NOT EXISTS `helpedQuoted` (\n\t`we\"ird` text NOT NULL,\n\tCONSTRAINT \"helpedQuoted_weird_known\" CHECK(typeof(\"we\"\"ird\") = 'text' AND \"we\"\"ird\" IN ('a''b', ''''''))\n);"
    )
  })
})
