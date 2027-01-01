/**
 * A staged file written as JSON in pieces is, put end to end, the JSON `StagedTable` writes, and a file with more rows
 * than one may have is refused. The one thing not to break: a comma stands between two rows and nowhere else.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedNote } from "@inventory/catalog-contract/Staging/values/StagedNote.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { rowsJsonOf, tableJsonOf } from "@inventory/catalog-domain/Staging/TableJson.rules"

const awkward = `3/4" \\ "Café" 日本 🔩\n`
const workbook = StagedHead.make({
  fileName: `${awkward}.xlsx`,
  kind: "Xlsx",
  sheet: O.some("Stock „Köln“"),
  headerRowNumber: 1,
  columns: [StagedColumn.make({ index: 0, letter: "A", label: awkward })],
  notes: [StagedNote.make({ kind: "BlankRows", level: "Info", message: awkward, rows: [3, 4] })]
})
const plain = StagedHead.make(Struct.assign(workbook, { kind: "Csv" as const, sheet: O.none(), notes: [] }))
const row = (rowNumber: number) =>
  StagedRow.make({ rowNumber, cells: [StagedCell.make({ text: awkward, shown: O.some("5 €") })] })

// The most rows a stored file may have, written out: the bound is `StagedTable`'s own.
const mostRows = 50_000

describe("a staged file written as JSON in pieces", () => {
  // Breaks with a comma too many or too few between the ranges, or when a field of the head is left out.
  it.effect.each([
    { what: "one range", head: workbook, ranges: [[row(2), row(3)]] },
    { what: "several ranges", head: workbook, ranges: [[row(2)], [row(3), row(4)], [row(5)]] },
    { what: "no range", head: workbook, ranges: [] },
    { what: "a range with no row", head: workbook, ranges: [[]] },
    { what: "ranges with no row beside others", head: workbook, ranges: [[], [row(2)], [], [row(3)], []] },
    { what: "no sheet and no note", head: plain, ranges: [[row(2)], [row(3)]] }
  ])(
    "is the JSON of the staged table: $what",
    Effect.fnUntraced(function* ({ head, ranges }): Effect.fn.Return<void, S.SchemaError> {
      const written = yield* Effect.forEach(ranges, (rows) => rowsJsonOf(rows), { concurrency: 1 })
      const pieces = yield* tableJsonOf({ head, ranges: written })
      const text = yield* Effect.promise(() => new Blob(A.map(pieces, (piece) => Uint8Array.from(piece))).text())
      const table = StagedTable.make(Struct.assign(head, { rows: A.flatten(ranges) }))
      const expected = yield* S.encodeEffect(S.fromJsonString(StagedTable))(table)
      expect(text).toBe(expected)
    })
  )

  // Breaks when the rows are not counted: `StagedTable` refused such a file when the whole of it was decoded.
  it.effect(
    "takes as many rows as a file may have and refuses one more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ReadonlyArray<Uint8Array>> {
      const written = yield* rowsJsonOf([row(2)])
      const most = [written, Struct.assign(written, { count: mostRows - 1 })]
      const pieces = yield* tableJsonOf({ head: plain, ranges: most })
      expect(pieces).toHaveLength(5)
      const refused = yield* Effect.flip(tableJsonOf({ head: plain, ranges: [...most, written] }))
      assertTrue(S.isSchemaError(refused))
    })
  )
})
