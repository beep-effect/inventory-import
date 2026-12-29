/**
 * The file read on the device refuses what a page must never keep: a file with a piece missing, repeated or out of
 * order, a workbook whose rows came from another sheet than its list says, and a sheet or a list on a CSV.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { LocalFile } from "@inventory/catalog-web/Reading/values/LocalFile.value"

const files = new TestSchema.Asserts(LocalFile)

const row = (rowNumber: number) => ({ rowNumber, cells: [{ text: `A-${rowNumber}` }] })
const first = { seq: 0, rows: [row(2)] }
const second = { seq: 1, rows: [row(3)] }
const csv = {
  start: {
    key: "local",
    head: {
      fileName: "stock.csv",
      kind: "Csv",
      sheet: null,
      headerRowNumber: 1,
      columns: [{ index: 0, letter: "A", label: "SKU" }],
      notes: []
    },
    rowCount: 2,
    chunkCount: 2
  },
  chunks: [first, second],
  workbook: null
} satisfies LocalFile.Encoded
const list = {
  sheets: [
    { name: "Stock", position: 1, visibility: "visible", rowCount: 3 },
    { name: "Bay 2", position: 2, visibility: "visible", rowCount: 1 }
  ],
  chosen: { name: "Stock", position: 1, sheetCount: 2, reason: "MostData", explanation: "It has the most data." }
} satisfies LocalFile.Encoded["workbook"]
const workbookOf = (sheet: string | null): LocalFile.Encoded => ({
  ...csv,
  start: { ...csv.start, head: { ...csv.start.head, kind: "Xlsx", sheet } },
  workbook: list
})
const pieces = "every piece of the file in order, carrying the rows its start announces"
const sheet = "a workbook with the sheet that was read, or a CSV with none"

describe("a file read whole on the device", () => {
  it("generates only files it accepts", () => {
    files.arbitrary().verifyGeneration()
  })

  it.effect("is written and read back as itself", () => files.verifyRoundTripEffect())

  it.effect(
    "is read from a CSV, and from a workbook with its sheets",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      for (const encoded of [csv, workbookOf("Stock")]) {
        const read = yield* LocalFile.decodeEffect(encoded).pipe(Effect.orDie)
        expect(read.chunks).toHaveLength(2)
      }
    })
  )

  it.effect.each<{ readonly wrong: string; readonly file: LocalFile.Encoded; readonly words: string }>([
    { wrong: "a missing piece", file: { ...csv, chunks: [first] }, words: pieces },
    { wrong: "pieces out of order", file: { ...csv, chunks: [second, first] }, words: pieces },
    { wrong: "a row sent twice", file: { ...csv, chunks: [first, { seq: 1, rows: first.rows }] }, words: pieces },
    { wrong: "rows of another sheet", file: workbookOf("Bay 2"), words: sheet },
    { wrong: "a workbook that does not say its sheet", file: workbookOf(null), words: sheet },
    { wrong: "a workbook without its sheets", file: { ...workbookOf("Stock"), workbook: null }, words: sheet },
    {
      wrong: "a sheet its list does not hold",
      file: { ...workbookOf("Stock"), workbook: { ...list, sheets: [] } },
      words: sheet
    },
    { wrong: "a CSV with sheets", file: { ...csv, workbook: list }, words: sheet }
  ])(
    "refuses $wrong",
    Effect.fnUntraced(function* ({ file, words }): Effect.fn.Return<void> {
      yield* files.decoding().failEffect(file, `Expected ${words}`)
    })
  )
})
