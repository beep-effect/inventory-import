/**
 * The reader worker hands the page each chunk of rows by postMessage, a structured clone, which keeps an Option's
 * fields and loses what makes it an Option. The rule that would hurt if wrong: every upload fails with "The file was
 * not saved". So a chunk crosses in the wire's form and the page decodes it; this holds that the round trip gives the
 * rows back, and that a decoded chunk sent as it is does not survive. The page's request to the reader crosses the
 * other way, in the wire's form too, and reads back as the request it was.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { JsonValue } from "@beep/schema/Wire"

import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { BrowserFile } from "@inventory/catalog-web/Reading/values/BrowserFile.value"
import { ReadRequest } from "@inventory/catalog-web/Reading/values/ReadRequest.value"
import { ReaderCause } from "@inventory/catalog-web/Reading/values/ReaderCause.value"
import { ReaderProgress } from "@inventory/catalog-web/Reading/values/ReaderProgress.value"
import { StagedRows } from "@inventory/catalog-web/Reading/values/StagedRows.value"
import { ReaderWorkbook, WorkbookDetails } from "@inventory/catalog-web/Reading/values/WorkbookDetails.value"
import { RowEstimate } from "@inventory/catalog-web/Upload/values/RowEstimate.value"

// Row 2 of an Excel file whose date cell shows a formatted day, and row 3 of plain cells.
const rows: ReadonlyArray<StagedRow> = [
  StagedRow.make({
    rowNumber: 2,
    cells: [
      StagedCell.make({ text: "BLT-0042", shown: O.none() }),
      StagedCell.make({ text: "45306", shown: O.some("2024-01-15") })
    ]
  }),
  StagedRow.make({ rowNumber: 3, cells: [StagedCell.make({ text: "NUT-0007", shown: O.none() })] })
]

describe("a chunk of rows crossing from the reader to the page", () => {
  it.effect(
    "decodes to the same rows after the copy, when it crosses in the wire's form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = yield* StagedRows.encodeEffect(rows)
      expect(wire.length).toBe(2)
      const crossed = yield* StagedRows.decodeEffect(structuredClone(wire))
      deepStrictEqual(crossed, rows)
    })
  )

  it.effect(
    "is refused by the wire when the decoded rows cross as they are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const error = yield* Effect.flip(StagedRows.encodeUnknownEffect(structuredClone(rows))).pipe(Effect.orDie)
      expect(error).toBeInstanceOf(S.SchemaError)
    })
  )
})

// The request crosses the other way: encoded by the page, cloned, decoded by the worker. Its sheet is written as null
// the first time and as the sheet's name once chosen, never as an Option, which the copy would turn into a plain
// object; and each request's sheet reads back after the copy as the one the page sent.
describe("a read request crossing from the page to the reader", () => {
  const requests = new TestSchema.Asserts(ReadRequest)
  const file = new File(["sku,name\nBLT-0042,Bolt\n"], "items.csv")
  const firstRead = ReadRequest.make({ file, sheet: O.none() })
  const chosenSheet = ReadRequest.make({ file, sheet: O.some("Stock") })

  it("generates only requests it accepts", () => {
    requests.arbitrary().verifyGeneration()
  })

  it.effect(
    "is written with a null sheet the first time, and with the sheet's name once one is chosen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* requests.encoding().succeedEffect(firstRead, { file, sheet: null })
      yield* requests.encoding().succeedEffect(chosenSheet, { file, sheet: "Stock" })
    })
  )

  it.effect.each([
    { read: "the first read", request: firstRead },
    { read: "a chosen sheet", request: chosenSheet }
  ])(
    "reads back after the copy as the request the page sent, for $read",
    Effect.fnUntraced(function* ({
      request
    }: {
      readonly request: ReadRequest
    }): Effect.fn.Return<void, S.SchemaError> {
      const wire = yield* ReadRequest.encodeEffect(request)
      // The sheet is copied; the file is handed on as it is. Node's structured clone gives a File back as a Blob
      // without its name, where the browser's keeps the File, so the copy of the file is the browser's to hold.
      const crossed = yield* ReadRequest.decodeEffect({ file: wire.file, sheet: structuredClone(wire.sheet) })
      deepStrictEqual(crossed.sheet, request.sheet)
      deepStrictEqual(crossed.file, request.file)
    })
  )

  it.effect("is encoded by the page and decoded by the worker back to itself", () => requests.verifyRoundTripEffect())
})

// What crosses between the page and the reader is written by one build and read by the same build, so nothing is
// stored; still, each schema of the wire keeps its encoded shape and its description byte for byte when its file moves.
describe("the reader wire's schemas", () => {
  const sheet = { name: "Stock", position: 1, visibility: "visible", rowCount: 12 } as const
  const chosen = {
    name: "Stock",
    position: 1,
    sheetCount: 1,
    reason: "OnlySheetWithData",
    explanation: "The only sheet with data."
  } as const

  /** What `encoded` decodes to, written back: the wire's shape, when the schema keeps it. */
  const writtenBack = <A, E>({
    encoded,
    schema
  }: {
    readonly schema: S.Codec<A, E>
    readonly encoded: E
  }): Effect.Effect<E, S.SchemaError> => S.decodeEffect(schema)(encoded).pipe(Effect.flatMap(S.encodeEffect(schema)))

  it.effect(
    "keep their encoded shapes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const file = new File(["sku\n"], "items.csv")
      const fileOnWire = yield* BrowserFile.encodeEffect(file)
      expect(fileOnWire).toBe(file)
      const progress = { rowsRead: 3, rowsAbout: null, exact: false }
      const progressOnWire = yield* writtenBack({ schema: ReaderProgress, encoded: progress })
      expect(progressOnWire).toEqual(progress)
      const counted = { rowsRead: 40, rowsAbout: 40, exact: true }
      const countedOnWire = yield* writtenBack({ schema: ReaderProgress, encoded: counted })
      expect(countedOnWire).toEqual(counted)
      const workbook = { sheets: [sheet], chosen }
      const detailsOnWire = yield* writtenBack({ schema: WorkbookDetails, encoded: workbook })
      expect(detailsOnWire).toEqual(workbook)
      const workbookOnWire = yield* writtenBack({ schema: ReaderWorkbook, encoded: workbook })
      expect(workbookOnWire).toEqual(workbook)
      const noWorkbook = yield* ReaderWorkbook.encodeEffect(O.none())
      expect(noWorkbook).toBeNull()
      const rowsOnWire = yield* StagedRows.encodeEffect(rows)
      expect(rowsOnWire).toEqual([
        { rowNumber: 2, cells: [{ text: "BLT-0042" }, { text: "45306", shown: "2024-01-15" }] },
        { rowNumber: 3, cells: [{ text: "NUT-0007" }] }
      ])
      const causeOnWire = yield* ReaderCause.encodeEffect(Cause.fail({ message: "The reader broke" }))
      const causeText = yield* JsonValue.FromJson.encodeEffect(causeOnWire)
      expect(causeText).toBe('[{"_tag":"Fail","error":{"message":"The reader broke"}}]')
    })
  )

  it("keep their descriptions", () => {
    expect(S.resolveAnnotations(ReadRequest)?.description).toBe("A file and sheet crossing to the reader worker")
    expect(S.resolveAnnotations(WorkbookDetails)?.description).toBe(
      "The sheets in an uploaded workbook and the sheet the reader chose"
    )
    expect(S.resolveAnnotations(ReaderWorkbook)?.description).toBe(
      "Workbook metadata, or null on the worker wire for a CSV"
    )
    expect(S.resolveAnnotations(ReaderProgress)?.description).toBe("Progress decoded from the reader worker")
    expect(S.resolveAnnotations(ReaderCause)?.description).toBe(
      "A failure of the reader worker, every reason with its stack, for the page's log"
    )
    expect(S.resolveAnnotations(StagedRows)?.description).toBe("One chunk of staged rows on the reader wire")
  })
})

// The worker sends a flag beside its total; the page keeps one of three cases, so a count with no total, or a
// negative count, never reaches the screen as "unknown".
describe("the reader's progress at receipt", () => {
  const rowsOfProgress = (encoded: unknown) =>
    O.map(ReaderProgress.decodeUnknownOption(encoded), (progress) => progress.rows)

  it("decodes to nothing yet, an estimate or a count", () => {
    deepStrictEqual(
      rowsOfProgress({ rowsRead: 0, rowsAbout: null, exact: false }),
      O.some(RowEstimate.cases.Unknown.make({}))
    )
    deepStrictEqual(
      rowsOfProgress({ rowsRead: 9, rowsAbout: 23, exact: false }),
      O.some(RowEstimate.cases.About.make({ n: 23 }))
    )
    deepStrictEqual(
      rowsOfProgress({ rowsRead: 40, rowsAbout: 40, exact: true }),
      O.some(RowEstimate.cases.Counted.make({ n: 40 }))
    )
  })

  it("refuses a count with no total, a count past its total and a negative count", () => {
    deepStrictEqual(rowsOfProgress({ rowsRead: 3, rowsAbout: null, exact: true }), O.none())
    deepStrictEqual(rowsOfProgress({ rowsRead: 41, rowsAbout: 40, exact: true }), O.none())
    deepStrictEqual(rowsOfProgress({ rowsRead: -1, rowsAbout: 40, exact: false }), O.none())
    deepStrictEqual(rowsOfProgress({ rowsRead: 1, rowsAbout: -40, exact: false }), O.none())
  })
})
