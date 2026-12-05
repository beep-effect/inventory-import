/**
 * The definition of done for moving workbook reading onto @beep/xlsx: the reader gives exactly the table (cells with
 * their type, text, displayed text and formula, row numbers, Notes, the sheet list and the sheet chosen) or exactly
 * the problem the SheetJS reader gave, for every workbook fixture and every sheet of it, and for files built by
 * hand. The SheetJS reader's results were recorded in test/fixtures/xlsx-expected/ while it was still installed;
 * the comparison reads those. `bun cli/src/bin.main.ts parity record xlsx` (from apps/inventory) writes current-reader
 * snapshots only for an intentional change of the table's wire shape.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { UnknownValue } from "@beep/schema/Wire"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { readXlsx } from "@inventory/catalog-web/Reading/Xlsx.rules"

import { asRecorded, readBytes, readText } from "../support/fixture.ts"
import { lyingExtent } from "../xlsxCorpus.ts"
import { xlsxParityCases } from "../xlsxParityCases.ts"

const bytesOf = (name: string): Uint8Array => readBytes(new URL(`../fixtures/spreadsheet/${name}`, import.meta.url))
const expectedUrl = (name: string) => new URL(`../fixtures/xlsx-expected/${name}.json`, import.meta.url)

const cases = xlsxParityCases(bytesOf)

describe("@beep/xlsx reads every workbook as the SheetJS reader did", () => {
  for (const item of cases) {
    it.effect(
      item.name,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const bytes = yield* item.bytes
        const fileName = item.name
        const expected = yield* UnknownValue.FromJson.decodeEffect(readText(expectedUrl(item.name)))
        const next = yield* readXlsx({ onProgress: () => {}, fileName, bytes, sheet: item.sheet, notes: [] }).pipe(
          Effect.result
        )
        const nextJson = yield* asRecorded(next)
        expect(nextJson).toEqual(expected)
      })
    )
  }

  // Not recorded, because here the SheetJS reader was wrong: it took a sheet's declared extent as the truth and
  // dropped the rows outside it without a word (rows 4 and 5 of this file). The new reader reads what the sheet holds.
  it.effect(
    "and reads the rows a sheet's declared extent leaves out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FileProblem> {
      const bytes = yield* lyingExtent
      const table = yield* readXlsx({ onProgress: () => {}, fileName: "lying.xlsx", bytes, sheet: O.none(), notes: [] })
      expect(A.map(table.rows, (row) => row.rowNumber)).toEqual([2, 3, 4, 5])
    })
  )
})
