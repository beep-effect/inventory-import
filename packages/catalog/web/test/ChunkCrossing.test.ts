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
import { assertSome, deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"

import { ReadRequest } from "../src/internal/protocol.ts"

const Chunk = S.Array(StagedRow)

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
      const wire = yield* S.encodeEffect(Chunk)(rows)
      const encoded = O.some(wire)
      assertSome(
        O.map(encoded, (wire) => wire.length),
        2
      )
      const crossed = yield* S.decodeEffect(Chunk)(structuredClone(wire))
      deepStrictEqual(crossed, rows)
    })
  )

  it.effect(
    "is refused by the wire when the decoded rows cross as they are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* Effect.exit(S.encodeUnknownEffect(Chunk)(structuredClone(rows)))
      expect(Exit.isFailure(exit)).toBe(true)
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
      const wire = yield* S.encodeEffect(ReadRequest)(request)
      // The sheet is copied; the file is handed on as it is. Node's structured clone gives a File back as a Blob
      // without its name, where the browser's keeps the File, so the copy of the file is the browser's to hold.
      const crossed = yield* S.decodeEffect(ReadRequest)({ file: wire.file, sheet: structuredClone(wire.sheet) })
      deepStrictEqual(crossed.sheet, request.sheet)
      deepStrictEqual(crossed.file, request.file)
    })
  )

  it.effect("is encoded by the page and decoded by the worker back to itself", () => requests.verifyRoundTripEffect())
})
