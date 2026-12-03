/**
 * A table read from a file has a kind and a format that agree: a csv table a csv format, an xlsx table a workbook
 * format (explorations/ideal-architecture/decisions/2026-12-01-schemas-admitting-impossible-states-tightened-stored-data-read-leniently.md).
 * Before, the two were chosen apart, so a csv table with a workbook's sheets was accepted and reached staging.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as S from "effect/Schema"

import { CsvFormat } from "@inventory/catalog-domain/Reading/values/CsvFormat.value"
import { SheetChoice } from "@inventory/catalog-domain/Reading/values/SheetChoice.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { WorkbookFormat } from "@inventory/catalog-domain/Reading/values/WorkbookFormat.value"
import { FileKind, SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"

const csvFormat = CsvFormat.make({ delimiter: ",", encoding: "utf-8" })
const workbookFormat = WorkbookFormat.fromSheets({
  sheets: [SheetSummary.make({ name: "Items", position: 1, visibility: "visible", rowCount: 3 })],
  chosen: SheetChoice.make({
    name: "Items",
    position: 1,
    sheetCount: 1,
    reason: "OnlySheetWithData",
    explanation: "The only sheet."
  })
})
const isTable = S.is(SpreadsheetTable)
const table = (pair: Pick<SpreadsheetTable, "kind" | "format">) => ({
  ...pair,
  fileName: "items",
  headerRowNumber: 1,
  columns: [],
  rows: [],
  notes: []
})
const agrees = (one: SpreadsheetTable): boolean =>
  Match.valueTags(one.format, { Csv: () => FileKind.is.Csv(one.kind), Xlsx: () => FileKind.is.Xlsx(one.kind) })

describe("a table's kind and its format", () => {
  it("are a table when they agree, as every reader builds them", () => {
    expect(isTable(table({ kind: "Csv", format: csvFormat }))).toBe(true)
    expect(isTable(table({ kind: "Xlsx", format: workbookFormat }))).toBe(true)
  })

  it("are refused when a csv table has a workbook format, or an xlsx table a csv format", () => {
    expect(isTable(table({ kind: "Csv", format: workbookFormat }))).toBe(false)
    expect(isTable(table({ kind: "Xlsx", format: csvFormat }))).toBe(false)
  })

  it.effect(
    "agree in every table the schema draws, so a property test never stages a contradiction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
      const drawn = yield* Arbitrary.sampleEffect(Arbitrary.schema(SpreadsheetTable), { count: 50, seed: 7 })
      expect(A.every(drawn, agrees)).toBe(true)
    })
  )
})
