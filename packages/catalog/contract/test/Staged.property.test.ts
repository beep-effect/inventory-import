/**
 * A staged file is what a browser sends before any review runs, so its schema is the one wall between a request and
 * the review: every row it admits has a row id, every row a note names is a row Excel could show, and the counts an
 * upload announces are ones the browser's own chunking produces. All data here is generated from the schemas.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type * as Brand from "effect/Brand"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { maxStagedRows, maxStoredRows } from "@inventory/catalog-contract/Staging/Staged.read"
import { UploadChunk, UploadStart, chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedCell, shownText } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { StagedNote } from "@inventory/catalog-contract/Staging/values/StagedNote.value"
import { StagedRow, maxColumns } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { UploadHead, maxNotes } from "@inventory/catalog-contract/Staging/values/UploadHead.value"

const runs = { arbitrary: { runs: 200 } }

describe("a staged row", () => {
  it.effect(
    "checks the number and cell bounds inside an upload chunk",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | UploadChunk> {
      const cell = StagedCell.make({ text: "AB-3", shown: O.none() })
      const row = StagedRow.make({ rowNumber: 9_999_999, cells: A.replicate(cell, 200) })
      const wire = yield* StagedRow.encodeEffect(row)
      const wireCell = yield* StagedCell.encodeEffect(cell)
      const decoding = new TestSchema.Asserts(UploadChunk).decoding()
      yield* decoding.succeedEffect({ seq: 0, rows: [wire] }, UploadChunk.make({ seq: 0, rows: [row] }))
      const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1()
      for (const [invalid, field] of [
        [{ ...wire, cells: [...wire.cells, wireCell] }, "cells"],
        [{ ...wire, rowNumber: 0 }, "rowNumber"],
        [{ ...wire, rowNumber: 10_000_000 }, "rowNumber"]
      ] as const) {
        const issue = yield* Effect.flip(decoding.decodeUnknownEffect({ seq: 0, rows: [invalid] }))
        expect(A.map(formatIssue(issue).issues, (entry) => entry.path)).toEqual([["rows", 0, field]])
      }
    })
  )

  it("uses a cell's display text when present, even when it is empty", () => {
    expect(shownText(StagedCell.make({ text: "45306", shown: O.none() }))).toBe("45306")
    expect(shownText(StagedCell.make({ text: "45306", shown: O.some("2024-01-15") }))).toBe("2024-01-15")
    expect(shownText(StagedCell.make({ text: "45306", shown: O.some("") }))).toBe("")
  })

  it.prop(
    "is numbered as Excel numbers it, so its row id names it and reads back its number",
    [Arbitrary.schema(StagedRow)],
    ([row]) => {
      const id = rowId({ rowNumber: row.rowNumber, part: O.none() })
      expect(id).toBe(`row-${row.rowNumber}`)
      expect(row.rowNumber).toBeGreaterThanOrEqual(1)
    },
    runs
  )

  it.prop(
    "has no more cells than a staged file may have columns",
    [Arbitrary.schema(StagedRow)],
    ([row]) => {
      expect(row.cells.length).toBeLessThanOrEqual(maxColumns)
    },
    runs
  )
})

describe("a staged head", () => {
  it.prop(
    "names its heading row and every row of its notes by a number a row id can carry",
    [Arbitrary.schema(StagedHead)],
    ([head]) => {
      const numbers = [head.headerRowNumber, ...A.flatMap(head.notes, (note) => note.rows)]
      for (const n of numbers) expect(rowId({ rowNumber: n, part: O.none() })).toBe(`row-${n}`)
    },
    runs
  )

  it.prop(
    "has between one and the most columns a file may have, each where Excel can put one",
    [Arbitrary.schema(StagedHead)],
    ([head]) => {
      expect(head.columns.length).toBeGreaterThanOrEqual(1)
      expect(head.columns.length).toBeLessThanOrEqual(maxColumns)
      for (const column of head.columns) {
        // XFD, Excel's last column, is index 16,383 (Excel's own limit, written out); its letters are one to three
        // capitals.
        expect(column.index).toBeGreaterThanOrEqual(0)
        expect(column.index).toBeLessThanOrEqual(16_383)
        expect(column.letter).toMatch(/^[A-Z]{1,3}$/)
      }
    },
    runs
  )

  it.prop(
    "says something in every note, of a kind named as the reader names them",
    [Arbitrary.schema(StagedHead)],
    ([head]) => {
      for (const note of head.notes) {
        expect(note.message.length).toBeGreaterThan(0)
        expect(note.kind).toMatch(/^[A-Za-z][A-Za-z0-9]*$/)
      }
    },
    runs
  )
})

/** This many copies of a note: none for 0 (`A.replicate` makes one at least). */
const copies: {
  (count: number): (note: StagedNote) => ReadonlyArray<StagedNote>
  (note: StagedNote, count: number): ReadonlyArray<StagedNote>
} = dual(2, (note: StagedNote, count: number): ReadonlyArray<StagedNote> =>
  count === 0 ? [] : A.replicate(note, count)
)

describe("a staged head's notes", () => {
  it.prop(
    "an upload sends at most the most a file may carry: that many is accepted, one more refused",
    [Arbitrary.schema(UploadHead), Arbitrary.schema(StagedNote)],
    ([head, drawn]) => {
      // As a reader writes it: the note names each row once.
      const note = StagedNote.make(Struct.assign(drawn, { rows: A.dedupe(drawn.rows) }))
      const full = [...head.notes, ...copies(note, maxNotes - head.notes.length)]
      expect(full.length).toBe(1000)
      expect(copies(note, maxNotes - full.length)).toEqual([])
      expect(UploadHead.is(Struct.assign(head, { notes: full }))).toBe(true)
      expect(UploadHead.is(Struct.assign(head, { notes: [...full, note] }))).toBe(false)
    },
    { arbitrary: { runs: 20 } }
  )

  it.effect.prop(
    "a file stored with more notes than an upload may send still reads, as the server reads it back",
    [Arbitrary.schema(UploadHead), Arbitrary.schema(StagedNote)],
    Effect.fnUntraced(function* ([head, note]): Effect.fn.Return<void, S.SchemaError> {
      const stored = StagedHead.make(Struct.assign(head, { notes: [...head.notes, ...copies(note, maxNotes + 1)] }))
      const json = yield* StagedHeadJson.encodeEffect(stored)
      const read = yield* StagedHeadJson.decodeEffect(json)
      expect(read.notes.length).toBe(head.notes.length + 1001)
      expect(read).toEqual(stored)
    }),
    { arbitrary: { runs: 10 } }
  )

  it.prop(
    "may name every row of a sheet, data or not",
    [Arbitrary.schema(StagedNote)],
    ([note]) => {
      // A label merged down a whole worksheet: 1,048,576 rows, Excel's last, far more than an import stages.
      const sheet = A.makeBy(1048576, Num.increment)
      expect(sheet.length).toBeGreaterThan(maxStoredRows)
      expect(StagedNote.is(Struct.assign(note, { rows: sheet }))).toBe(true)
    },
    { arbitrary: { runs: 5 } }
  )
})

/** The start of an upload of a CSV with two columns, as the browser sends it: 1,200 rows in three pieces. */
const start = {
  key: "upload-1",
  head: {
    fileName: "items.csv",
    kind: "Csv",
    sheet: null,
    headerRowNumber: 1,
    columns: [
      { index: 0, letter: "A", label: "SKU" },
      { index: 1, letter: "B", label: "Name" }
    ],
    notes: []
  },
  rowCount: 1200,
  chunkCount: 3
}
const starts = new TestSchema.Asserts(UploadStart)

// Breaks when the two bounds are made one: the imports and drafts saved under a higher limit would no longer be read.
it("a stored import may hold more rows than a new one may have", () => {
  expect(maxStagedRows).toBe(3_000)
  expect(maxStoredRows).toBeGreaterThan(maxStagedRows)
})

describe("the start of an upload", () => {
  // Breaks when the wire holds an upload to the import limit: the person would read a bad request, not the file's words.
  it("may announce more rows than one import takes, so the server can say what is wrong", () => {
    const announces = (rowCount: number) =>
      S.decodeUnknownOption(UploadStart)({ ...start, rowCount, chunkCount: Math.ceil(rowCount / chunkRows) })
    expect(O.map(announces(maxStagedRows + 1), ({ rowCount }) => rowCount)).toEqual(O.some(3_001))
    expect(announces(maxStoredRows + 1)).toEqual(O.none())
  })

  it.prop(
    "announces at least one row and no more than a stored import holds",
    [Arbitrary.schema(UploadStart)],
    ([start]) => {
      expect(start.rowCount).toBeGreaterThanOrEqual(1)
      expect(start.rowCount).toBeLessThanOrEqual(maxStoredRows)
      expect(start.chunkCount).toBeGreaterThanOrEqual(1)
    },
    runs
  )

  it.prop(
    "is refused when its pieces cannot carry its rows: one piece more than rows, or one fewer than they need",
    [Arbitrary.schema(UploadStart)],
    ([start]) => {
      expect(start.chunkCount).toBeLessThanOrEqual(start.rowCount)
      expect(start.chunkCount * chunkRows).toBeGreaterThanOrEqual(start.rowCount)
      expect(UploadStart.is({ ...start, chunkCount: start.rowCount + 1 })).toBe(false)
      const fewest = Math.ceil(start.rowCount / chunkRows)
      if (fewest > 1) expect(UploadStart.is({ ...start, chunkCount: fewest - 1 })).toBe(false)
    },
    runs
  )

  it.prop(
    "is refused when its file carries more notes than an upload may send",
    [Arbitrary.schema(UploadStart), Arbitrary.schema(StagedNote)],
    ([start, note]) => {
      const notes = [...start.head.notes, ...copies(note, maxNotes + 1 - start.head.notes.length)]
      expect(UploadStart.is({ ...start, head: Struct.assign(start.head, { notes }) })).toBe(false)
    },
    { arbitrary: { runs: 20 } }
  )

  it.effect.prop(
    "says which field is wrong when its pieces cannot carry its rows: the number of pieces",
    [Arbitrary.schema(UploadStart)],
    Effect.fnUntraced(function* ([start]): Effect.fn.Return<
      void,
      | S.SchemaError
      | {
          readonly key: string & Brand.Brand<"UploadKey">
          readonly head: UploadHead
          readonly rowCount: number
          readonly chunkCount: number
        }
    > {
      const wire = yield* UploadStart.encodeEffect(start)
      const refused = yield* Effect.flip(UploadStart.decodeEffect({ ...wire, chunkCount: wire.rowCount + 1 }))
      const issues = SchemaIssue.makeFormatterStandardSchemaV1()(refused.issue).issues
      expect(A.map(issues, (issue) => issue.path)).toEqual([["chunkCount"]])
    }),
    runs
  )

  it.effect("is sent and read back as itself, for every start the browser can announce", () =>
    starts.verifyRoundTripEffect(runs.arbitrary)
  )

  // The words are this repository's own, in the 400 the browser gets: the pieces, the rows, and why.
  it.effect("refuses three pieces for two rows, saying why on the number of pieces", () =>
    starts
      .decoding()
      .failEffect(
        { ...start, rowCount: 2, chunkCount: 3 },
        `3 pieces cannot carry 2 rows: each carries one row at least and ${chunkRows} at most\n  at ["chunkCount"]`
      )
  )

  it.effect("refuses two pieces for 1,200 rows, saying why on the number of pieces", () =>
    starts
      .decoding()
      .failEffect(
        { ...start, rowCount: 1200, chunkCount: 2 },
        `2 pieces cannot carry 1200 rows: each carries one row at least and ${chunkRows} at most\n  at ["chunkCount"]`
      )
  )

  it.prop(
    "accepts the pieces the browser cuts its rows into, and numbers every piece the chunk accepts",
    [Arbitrary.schema(UploadStart)],
    ([start]) => {
      // The browser cuts the rows into pieces of `chunkRows`: that many pieces is always a count a start may announce.
      const pieces = Math.ceil(start.rowCount / chunkRows)
      expect(UploadStart.is({ ...start, chunkCount: pieces })).toBe(true)
      const lastSeq = UploadChunk.fields.seq
      assertTrue(S.is(lastSeq)(start.chunkCount - 1))
      expect(S.is(lastSeq)(start.chunkCount)).toBe(start.chunkCount < maxStoredRows)
    },
    runs
  )
})

describe("an upload chunk payload", () => {
  it.effect(
    "accepts the adjacent valid sequence numbers and batch sizes at both bounds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SchemaIssue.Issue | UploadChunk> {
      const row = StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "AB-3", shown: O.none() })] })
      const wireRow = yield* StagedRow.encodeEffect(row)
      const one = { seq: 0, rows: [wireRow] }
      const decoding = new TestSchema.Asserts(UploadChunk).decoding()
      const decode = decoding.decodeUnknownEffect
      const first = yield* decode(one)
      expect(first).toEqual(UploadChunk.make({ seq: 0, rows: [row] }))
      const last = yield* decode({ ...one, seq: 49_999 })
      expect(last).toEqual(UploadChunk.make({ seq: 49_999, rows: [row] }))
      const full = yield* decode({ ...one, rows: A.replicate(wireRow, 500) })
      expect(full).toEqual(UploadChunk.make({ seq: 0, rows: A.replicate(row, 500) }))

      const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1()
      for (const [invalid, field] of [
        [{ ...one, seq: -1 }, "seq"],
        [{ ...one, seq: 50_000 }, "seq"],
        [{ ...one, rows: [] }, "rows"],
        [{ ...one, rows: A.replicate(wireRow, 501) }, "rows"]
      ] as const) {
        const issue = yield* Effect.flip(decode(invalid))
        expect(A.map(formatIssue(issue).issues, (entry) => entry.path)).toEqual([[field]])
      }
    })
  )
})
