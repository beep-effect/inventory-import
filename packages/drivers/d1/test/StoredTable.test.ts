/**
 * The stored shape's schemas generate only values they accept (schema-first rule SF-7), and the SQL reader behind
 * `D1Test.storedShape` and `declaredShape` writes SQL in one form, finds every check of a `CREATE TABLE` with its name,
 * splits an index's key into its parts and reads each part as a column or an expression.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import {
  IndexPart,
  SqlText,
  SqlWord,
  StoredCheck,
  StoredColumn,
  StoredForeignKey,
  StoredIndex,
  StoredTable,
  StoredUnique
} from "@beep/d1/StoredTable"

import { partOf } from "../src/internal/indexPart.ts"
import { checksIn, indexPartsIn, sqlText } from "../src/internal/sqlText.ts"

const runs = { runs: 50 }

describe("every stored-shape schema generates only valid values", () => {
  it("SqlWord", () => new TestSchema.Asserts(SqlWord).arbitrary().verifyGeneration(runs))
  it("SqlText", () => new TestSchema.Asserts(SqlText).arbitrary().verifyGeneration(runs))
  it("StoredColumn", () => new TestSchema.Asserts(StoredColumn).arbitrary().verifyGeneration(runs))
  it("StoredForeignKey", () => new TestSchema.Asserts(StoredForeignKey).arbitrary().verifyGeneration(runs))
  it("IndexPart", () => new TestSchema.Asserts(IndexPart).arbitrary().verifyGeneration(runs))
  it("StoredIndex", () => new TestSchema.Asserts(StoredIndex).arbitrary().verifyGeneration(runs))
  it("StoredUnique", () => new TestSchema.Asserts(StoredUnique).arbitrary().verifyGeneration(runs))
  it("StoredCheck", () => new TestSchema.Asserts(StoredCheck).arbitrary().verifyGeneration(runs))
  it("StoredTable", () => new TestSchema.Asserts(StoredTable).arbitrary().verifyGeneration(runs))
})

describe("the stored shape's schemas", () => {
  it.effect(
    "read a type or an action in capitals, SQL in its written form, and fill the defaults SQLite leaves out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const type = yield* S.decodeEffect(SqlWord)("text")
      expect(type).toBe("TEXT")
      const condition = yield* S.decodeEffect(SqlText)("\"role\"  IN ( 'a','b' )")
      expect(condition).toBe("\"role\" IN ('a', 'b')")
      const key = yield* S.decodeEffect(StoredForeignKey)({
        columns: ["userId"],
        foreignTable: "user",
        foreignColumns: ["id"],
        onDelete: "cascade"
      })
      expect([key.onDelete, key.onUpdate]).toEqual(["CASCADE", "NO ACTION"])
      expect(IndexPart.cases.Column.make({ name: "sku", descending: false }).collation).toBe("BINARY")
      const part = yield* S.decodeEffect(IndexPart)(
        IndexPart.cases.Column.make({ name: "sku", collation: "nocase", descending: false })
      )
      expect(part).toEqual(IndexPart.cases.Column.make({ name: "sku", collation: "NOCASE", descending: false }))
    })
  )
})

describe("sqlText", () => {
  it("distinguishes the NULL keyword from a quoted non-column in a take-back check", () => {
    const columns = ["takeBackId", "takenBackAt"]
    const stored = "(takeBackId IS NULL) = (takenBackAt IS NULL)"
    expect(sqlText('("takeBackId" IS NULL) = ("takenBackAt" IS NULL)', columns)).toBe(stored)
    expect(sqlText('(takeBackId IS "NULL") = (takenBackAt IS "NULL")', columns)).not.toBe(stored)
  })

  it("drops identifier quotes, comments and extra spaces and keeps a literal exactly", () => {
    expect(sqlText("\"role\" IN ('admin',  'a \"b\"  c') -- a note", ["role"])).toBe("role IN ('admin', 'a \"b\"  c')")
    expect(sqlText("length( reference )\n  = 32 /* why */ AND x", [])).toBe("length(reference) = 32 AND x")
  })
})

describe("checksIn", () => {
  it("finds a column's check and the table's, each with its name when one is written", () => {
    const table = `CREATE TABLE t (
      role TEXT NOT NULL CHECK (role IN ('a', 'b')),
      note TEXT, -- a CHECK (in a comment) is not one
      label TEXT DEFAULT 'CHECK (x)',
      CONSTRAINT "t_note_short" CHECK (length(note) <= 10)
    )`
    expect(checksIn(table)).toEqual([
      { name: O.none(), sql: "role IN ('a', 'b')" },
      { name: O.some("t_note_short"), sql: "length(note) <= 10" }
    ])
  })
})

describe("indexPartsIn and partOf", () => {
  it("splits the key at its top-level commas and reads a column, its collation and order, or an expression", () => {
    const parts = indexPartsIn(`CREATE INDEX i ON "item" (organizationId, lower(sku, 'a,b') DESC, sku COLLATE NOCASE)`)
    expect(parts).toEqual(["organizationId", "lower(sku, 'a,b') DESC", "sku COLLATE NOCASE"])
    const columns = ["organizationId", "sku"]
    expect(A.map(parts, (text) => partOf({ text, columns }))).toEqual([
      IndexPart.cases.Column.make({ name: "organizationId", descending: false }),
      IndexPart.cases.Expression.make({ sql: "lower(sku, 'a,b')", descending: true }),
      IndexPart.cases.Column.make({ name: "sku", collation: "NOCASE", descending: false })
    ])
  })
})
