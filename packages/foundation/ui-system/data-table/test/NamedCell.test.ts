import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"
import { CellName } from "@beep/table-schema/TableDefinition"

import { CellMismatch } from "@inventory/data-table/Cell.component"
import { asANumber } from "@inventory/data-table/FormatChoice.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import type { CellEntry, CellProps } from "@inventory/data-table/Kit.rules"
import { Drawn, Kit } from "@inventory/data-table/Kit.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import type { CellReadingProps } from "@inventory/data-table/NamedCell.rules"
import { NamedCell } from "@inventory/data-table/NamedCell.rules"
import { ColumnProblem } from "@inventory/data-table/Resolve.rules"
import { TableProblem } from "@inventory/data-table/Table.rules"
import { CellProblem } from "@inventory/data-table/values/CellProblem.value"

import { Cents, CentsType, Money, Sku, catalogKit, testFloor } from "./Table.fixture.ts"
import { TablePreview } from "./TablePreview.fixture.ts"

// The moment every cell is drawn at.
const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)

const markup = (drawn: Drawn): string =>
  Drawn.$match(drawn, {
    Blank: () => "Blank",
    Missing: () => "Missing",
    Mismatch: ({ expected }) => `Mismatch ${expected}`,
    Refused: ({ reason }) => `Refused ${reason}`,
    Shown: ({ element }: { readonly element: React.ReactElement }) => ReactDOMServer.renderToStaticMarkup(element)
  })

// The cells a test kit registers, each returning its value as text so a draw reads plainly.
const AsCode = (props: CellProps<string>) => `code ${props.value}`
const AsSku = (props: CellProps<Sku>) => `sku ${props.value}`
const Count = (props: CellProps<ReadonlyArray<{ readonly cost: Cents }>>) => `${props.value.length} groups`
const AtBy = (props: CellReadingProps<DateTime.Utc, { readonly by: string }>) =>
  `${DateTime.formatIso(props.value)} by ${props.fields.by} (${A.join(R.keys(props.fields), ",")})`

const cells = {
  Code: NamedCell.of(S.String, AsCode, (value) => `the code ${value}`),
  SkuCode: NamedCell.of(Sku, AsSku),
  Groups: NamedCell.of(S.Array(S.Struct({ cost: Cents })), Count),
  AtBy: NamedCell.reading({ by: S.String }, S.DateTimeUtc, AtBy)
}

const kit = Kit.withCells(catalogKit, cells)

// A row with a plain text, a stock code, a list of groups holding a value type with its own entry, and a time with
// who set it.
class Line extends S.Opaque<Line, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.String,
    sku: Sku,
    groups: S.Array(S.Struct({ cost: Cents })),
    at: S.DateTimeUtc,
    by: S.String,
    count: S.Int
  })
) {}

const metadata = Result.getOrThrow(
  Metadata.fromSchema(Line, kit.valueTypes, { primaryKey: "code", titleProperty: "code" })
)

const named = (name: string): CellEntry => kit.cells.pipe(HashMap.get(CellName.make(name)), O.getOrThrow)

const line = Line.make({
  code: "not a sku",
  sku: Sku.make("ABC-1234"),
  groups: [{ cost: Cents.make(250) }],
  at: DateTime.makeUnsafe("2024-06-19T10:00:00.000Z"),
  by: "Sample import",
  count: 3
})

describe("Kit.withCells", () => {
  it("registers each cell under its name, classified against the kit's value types, with no problems", () => {
    expect(kit.problems).toEqual([])
    expect(kit.cells.pipe(HashMap.keys, A.fromIterable, A.sort(Order.String))).toEqual([
      "AtBy",
      "Code",
      "Groups",
      "SkuCode"
    ])
    expect(named("Code").type.type).toBe("String")
    expect(named("Groups").type.type).toBe("Array")
    expect(named("AtBy").type.type).toBe("Timestamp")
    expect(A.map(named("AtBy").reads, (read) => [read.field, read.type.type, read.presence])).toEqual([
      ["by", "String", "Required"]
    ])
    // The stock code's schema names a value type the kit made known, so the registration keeps its identity.
    expect(named("SkuCode").valueType).toEqual(O.some("@inventory/data-table/Sku"))
    expect(named("Code").valueType).toEqual(O.none())
  })

  it("keeps the first cell of a name and says the second", () => {
    const twice = Kit.withCells(kit, { Code: NamedCell.of(S.String, () => "second") })
    expect(twice.problems).toEqual([CellProblem.cases.CellNamedTwice.make({ cell: CellName.make("Code") })])
    const first = twice.cells.pipe(HashMap.get(CellName.make("Code")), O.getOrThrow)
    const table = TablePreview.of(metadata, twice).columns("code").column("code", { named: first })
    expect(markup(O.getOrThrow(A.head(table.columns)).draw(line, reading))).toBe("code not a sku")
  })

  it("refuses a schema or a field the adapter cannot type, each path starting at the cell's name", () => {
    const symbol = Symbol("unnameable")
    const refused = Kit.withCells(testFloor, {
      Either: NamedCell.of(S.Union([S.String, S.Finite]), () => "either"),
      Reads: NamedCell.reading({ odd: S.Unknown, "": S.String, [symbol]: S.String }, S.String, () => "reads")
    })
    expect(refused.problems).toHaveLength(2)
    assertTrue(A.every(refused.problems, CellProblem.guards.CellShapeRefused))
    expect(
      A.flatMap(refused.problems, (problem) =>
        CellProblem.guards.CellShapeRefused(problem) ? A.map(problem.fields, (field) => field.path) : []
      )
    ).toEqual([["Either"], ["Reads", "odd"], ["Reads", ""], ["Reads", "Symbol(unnameable)"]])
    expect(HashMap.size(refused.cells)).toBe(0)
  })

  it("refuses a name that is not a cell's name", () => {
    const lower = Kit.withCells(testFloor, { code: NamedCell.of(S.String, AsCode) })
    expect(lower.problems).toEqual([CellProblem.cases.NotACellName.make({ name: "code" })])
    expect(HashMap.size(lower.cells)).toBe(0)
  })

  it("keeps its cells when value types are added after them", () => {
    const later = Kit.byValueType(Kit.withCells(testFloor, { Code: NamedCell.of(S.String, AsCode) }), [
      Kit.valueType(CentsType, { cell: Money, filters: ["Range"], metrics: ["Sum"], groupings: [] })
    ])
    expect(A.fromIterable(HashMap.keys(later.cells))).toEqual(["Code"])
    expect(later.problems).toEqual([])
  })
})

describe("a named cell in a column", () => {
  const table = TablePreview.of(metadata, kit)
    .columns("code", "sku", "groups", "at", "count")
    .column("code", { named: named("SkuCode") })
    .column("sku", { named: named("SkuCode") })
    .column("groups", { named: named("Groups") })
    .column("at", { named: named("AtBy") })
  const column = (name: string) => O.getOrThrow(A.findFirst(table.columns, (found) => found.property.name === name))

  it("draws a plain text its schema refuses as a Mismatch, and a stock code as the cell", () => {
    const drawn = column("code").draw(line, reading)
    expect(drawn).toEqual(Drawn.Mismatch({ expected: "@inventory/data-table/Sku" }))
    const screenWords = Drawn.$is("Mismatch")(drawn)
      ? ReactDOMServer.renderToStaticMarkup(React.createElement(CellMismatch, { expected: drawn.expected }))
      : ""
    expect(screenWords).toContain(">Not a valid sku</span>")
    expect(markup(column("sku").draw(line, reading))).toBe("sku ABC-1234")
  })

  it("is the property's own cell: from the property level, writing no format, with no nested problem", () => {
    expect(A.map(table.columns, (found) => [found.property.name, found.from.cell])).toEqual([
      ["code", "Property"],
      ["sku", "Property"],
      ["groups", "Property"],
      ["at", "Property"],
      ["count", "DataType"]
    ])
    assertNone(column("at").writes)
    expect(A.flatMap(table.columns, (found) => found.problems)).toEqual([])
    const floorGroups = O.getOrThrow(A.head(TablePreview.of(metadata, kit).columns("groups").columns))
    expect(floorGroups.problems).toHaveLength(1)
    assertTrue(A.every(floorGroups.problems, ColumnProblem.$is("NestedNotDrawn")))
  })

  it("receives the fields it declares from the row, and nothing else of it", () => {
    expect(markup(column("at").draw(line, reading))).toBe("2024-06-19T10:00:00.000Z by Sample import (by)")
  })

  it("draws a row with a missing or wrong-typed sibling as a Mismatch", () => {
    const { by: _by, ...without } = line
    const lacking = TablePreview.of(
      Result.getOrThrow(
        Metadata.fromSchema(S.Struct({ code: S.String, at: S.DateTimeUtc }), kit.valueTypes, {
          primaryKey: "code",
          titleProperty: "code"
        })
      ),
      kit
    )
      .columns("at")
      .column("at", { named: named("AtBy") })
    assertTrue(Drawn.$is("Mismatch")(O.getOrThrow(A.head(lacking.columns)).draw(without, reading)))
    assertTrue(Drawn.$is("Shown")(O.getOrThrow(A.head(lacking.columns)).draw(line, reading)))
    const mistyped = TablePreview.of(
      Result.getOrThrow(
        Metadata.fromSchema(S.Struct({ code: S.String, at: S.DateTimeUtc, by: S.Int }), kit.valueTypes, {
          primaryKey: "code",
          titleProperty: "code"
        })
      ),
      kit
    )
      .columns("at")
      .column("at", { named: named("AtBy") })
    assertTrue(Drawn.$is("Mismatch")(O.getOrThrow(A.head(mistyped.columns)).draw({ ...without, by: 3 }, reading)))
  })

  it("never calls its cell for a value with no row: its words stand in, else the column's type draws it", () => {
    const words = TablePreview.of(metadata, kit)
      .columns("code")
      .column("code", { named: named("Code") })
    const code = O.getOrThrow(A.head(words.columns))
    expect(markup(code.drawValue("A-1", O.none(), O.none(), reading))).toBe("the code A-1")
    expect(markup(column("at").drawValue(line.at, O.none(), O.none(), reading))).toBe("2024-06-19T10:00:00.000Z")
  })

  it("says its words, unless the screen's own override gives words", () => {
    const words = TablePreview.of(metadata, kit)
      .columns("code")
      .column("code", { named: named("Code") })
    expect(O.map(O.getOrThrow(A.head(words.columns)).words, (say) => say("A-1"))).toEqual(
      O.some(O.some("the code A-1"))
    )
    const own = TablePreview.of(metadata, kit)
      .columns("code")
      .column("code", { named: named("Code"), words: (value) => `own ${value}` })
    expect(O.map(O.getOrThrow(A.head(own.columns)).words, (say) => say("A-1"))).toEqual(O.some(O.some("own A-1")))
  })

  it("is refused beside a format, as a written cell is", () => {
    const both = TablePreview.of(metadata, kit)
      .columns("count")
      .column("count", { named: named("Code"), format: asANumber })
    expect(both.problems).toEqual([TableProblem.CellAndFormat({ name: "count" })])
  })
})

describe("a value type's words", () => {
  it("are said only of a value its schema admits", () => {
    const entry = Kit.valueType(CentsType, {
      cell: Money,
      words: (value) => `${value} cents`,
      filters: ["Range"],
      metrics: [],
      groupings: []
    })
    const say = O.getOrThrow(entry.words)
    expect([say(250), say(-1), say("250")]).toEqual([O.some("250 cents"), O.none(), O.none()])
    assertNone(Kit.valueType(CentsType).words)
  })
})
