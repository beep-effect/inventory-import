/**
 * A valid file is never refused for what the reader says of it. Each file here made the browser refuse its own reading:
 * a note that named a row once for each cell, or a table that does not start in column A. Each is read by the real
 * worker module and sent by the real upload, and the start it sends is read back as the server reads it.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { vi } from "vitest"

import { UploadStart, uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { AttemptAnswer } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { startUpload } from "@inventory/catalog-web/Upload/Upload.atoms"
import { UploadEnd } from "@inventory/catalog-web/Upload/values/UploadEnd.value"

import { importId, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"
import { built, text, workbookStart, worksheet } from "../xlsxCorpus.ts"

import "../../src/Reading/Reader.main.ts"

/** The two sides of the worker: the handler its module sets, and the page's worker that is told what it posts. */
const threads = vi.hoisted(() => {
  const handlers: Array<unknown> = []
  let tell = (_data: unknown): void => {}
  Object.assign(globalThis, {
    self: {
      postMessage: (message: unknown) => tell(structuredClone(message)),
      set onmessage(handler: unknown) {
        handlers.push(handler)
      }
    }
  })
  return {
    handlers,
    listen: (told: (data: unknown) => void) => {
      tell = told
    }
  }
})

const toastModule = vi.hoisted(() => ({
  toast: Object.assign(
    vi.fn(() => "1"),
    { error: vi.fn(() => "1"), dismiss: vi.fn() }
  ),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))
vi.mock("../../src/Review/ReviewStep.screen.tsx", () => ({ ReviewStep: () => null }))

/** The page's worker, answered by the reader's own module. */
class ReaderWorker {
  readonly onmessage: ((event: { readonly data: unknown }) => void) | null = null
  readonly onerror = null
  postMessage(data: unknown) {
    threads.listen((said) => this.onmessage?.({ data: said }))
    O.map(A.last(threads.handlers).pipe(O.filter(P.isFunction)), (handler) => handler({ data }))
  }
  terminate() {}
}
afterEach(() => vi.unstubAllGlobals())

/** The upload of `file` from the page: how it ended, and the start the server was sent, as it crosses the wire. */
const uploaded = Effect.fnUntraced(function* (
  file: File
): Effect.fn.Return<{ readonly end: UploadEnd; readonly starts: ReadonlyArray<UploadStart> }, never, Scope.Scope> {
  vi.stubGlobal("Worker", ReaderWorker)
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { pathname: "/items" } }))
  const session = sessionStandIn(memberOf({ ...memberStart, id: "mem_dana", account: "mem_dana" }))
  const starts: Array<UploadStart> = []
  const registry = yield* registryOnTestClock({
    ...registryStart,
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked),
    endpoints: {
      imports: {
        beginUpload: ({ payload }) =>
          Effect.sync(() => {
            starts.push(payload)
            return Result.succeed(AttemptAnswer.make({ id: importId, stands: "Uploading" }))
          }),
        putChunk: ({ payload }) => Effect.succeed(Result.succeed({ seq: payload.seq, rows: payload.rows.length })),
        finishUpload: () => Effect.succeed(Result.succeed(viewAt({ change: 1, rowCount: 1 }))),
        discardUpload: () => Effect.succeed(uploadDiscard(true))
      }
    }
  })
  registry.mount(startUpload)
  const end = yield* Effect.callback<UploadEnd>((resume) => {
    registry.set(startUpload, { sheet: O.none(), file, onEnd: (end) => resume(Effect.succeed(end)) })
  })
  return { end, starts }
})

const csv = (content: string) => Effect.succeed(new File([content], "items.csv"))
const workbook = (input: { readonly rows: string; readonly codes: ReadonlyArray<string> }) =>
  Effect.map(
    built({ ...workbookStart, codes: input.codes, sheet: worksheet(input.rows, "") }),
    (bytes) => new File([new Uint8Array(bytes)], "items.xlsx")
  )
const headings = `<row r="1">${text("A1", "SKU")}${text("B1", "Bin")}${text("C1", "Item")}</row>`

describe("a note names a row once, however many of its cells it is about", () => {
  it.effect.each([
    {
      name: "two inch marks in one quoted cell of a CSV",
      file: csv('SKU,Item\nA-1,"2" x 4" stud"\nA-2,Bolt\n'),
      kind: "StrayQuote",
      rows: [2],
      message: 'Row 2 has a quote (") in an odd place; check how it was split into columns.'
    },
    {
      name: "two CSV rows, one of them with two stray quotes",
      file: csv('SKU,Item\nA-1,"2" x 4" stud"\nA-2,"6" pipe"\n'),
      kind: "StrayQuote",
      rows: [2, 3],
      message: 'Rows 2 and 3 have a quote (") in an odd place; check how they were split into columns.'
    },
    {
      name: "two numbers of one workbook row shown with leading zeros",
      file: workbook({
        codes: ["00000"],
        rows: `${headings}<row r="2"><c r="A2" s="1"><v>123</v></c><c r="B2" s="1"><v>45</v></c>${text("C2", "Bolt")}</row>`
      }),
      kind: "LeadingZeros",
      rows: [2],
      message:
        "2 numbers are displayed with leading zeros: A2 shows 00123, stored as 123 and B2 shows 00045, stored as 45. For codes such as SKUs, use the displayed text."
    },
    {
      name: "two numbers of one workbook row with more than 15 digits",
      file: workbook({
        codes: [],
        rows: `${headings}<row r="2"><c r="A2"><v>1234567890123456</v></c><c r="B2"><v>6543210987654321</v></c>${text("C2", "Bolt")}</row>`
      }),
      kind: "LongNumbers",
      rows: [2],
      message:
        "2 numbers have more than 15 digits: A2 (1234567890123460) and B2 (6543210987654320). Excel keeps only 15, so the last digits were lost before the file was saved. If they are codes, format the column as Text in Excel and type them again."
    }
  ])(
    "$name",
    Effect.fnUntraced(function* ({ file, kind, rows, message }): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const chosen = yield* file
      const { end, starts } = yield* uploaded(chosen)
      expect(end).toEqual(UploadEnd.cases.Arrived.make({}))
      const received = yield* receivedOf(starts)
      expect(A.filter(received.head.notes, (note) => note.kind === kind)).toEqual([
        { kind, level: "Warning", message, rows }
      ])
    })
  )
})

/** The one start sent, encoded for the wire and decoded with the schema the server decodes it with. */
const receivedOf = Effect.fnUntraced(function* (
  starts: ReadonlyArray<UploadStart>
): Effect.fn.Return<UploadStart, S.SchemaError> {
  const [start, ...others] = starts
  assertTrue(P.isNotUndefined(start) && A.isReadonlyArrayEmpty(others), "expected one start")
  const wire = yield* UploadStart.encodeEffect(start)
  return yield* UploadStart.decodeEffect(wire)
})

const fromB = [
  { index: 0, letter: "B", label: "SKU" },
  { index: 1, letter: "C", label: "Item" }
]

describe("a table that does not start in column A keeps the file's own letters", () => {
  it.effect.each([
    { name: "a CSV with an empty first column", file: csv(",SKU,Item\n,A-1,Bolt\n"), columns: fromB },
    {
      name: "a CSV whose first column has values and no heading, which is a column like any other",
      file: csv(",Name,Unit\nBLT-1,Bolt,Each\nBLT-2,Nut,Each\n"),
      columns: [
        { index: 0, letter: "A", label: "Column A" },
        { index: 1, letter: "B", label: "Name" },
        { index: 2, letter: "C", label: "Unit" }
      ]
    },
    {
      name: "a workbook table at B2",
      file: workbook({
        codes: [],
        rows: `<row r="2">${text("B2", "SKU")}${text("C2", "Item")}</row><row r="3">${text("B3", "A-1")}${text("C3", "Bolt")}</row>`
      }),
      columns: fromB
    }
  ])(
    "$name",
    Effect.fnUntraced(function* ({ file, columns }): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const chosen = yield* file
      const { end, starts } = yield* uploaded(chosen)
      expect(end).toEqual(UploadEnd.cases.Arrived.make({}))
      const received = yield* receivedOf(starts)
      expect(received.head.columns).toEqual(columns)
    })
  )
})

describe("a file is accepted however many rows its notes name", () => {
  const first = `<row r="2">${text("A2", "A-1")}${text("B2", "7")}${text("C2", "Bolt")}</row>`
  const total = `<row r="3">${text("A3", "Total")}${text("B3", "7")}</row>`

  it.effect.each([
    {
      name: "blank rows down to a stray value, each counted by the sentence, and the total row still named",
      rows: `${total}<row r="300000">${text("A300000", "x")}</row>`,
      notes: [
        { kind: "BlankRows", rows: [], message: "Skipped 299996 blank rows: rows 4, 5, 6 and 299993 more." },
        {
          kind: "TotalRow",
          rows: [3],
          message: "Row 3 looks like a total. It is kept as a row: use it to check the sums, not as items."
        }
      ]
    },
    {
      name: "few enough to store, so each is named",
      rows: `<row r="5">${text("A5", "A-2")}${text("B5", "8")}${text("C5", "Nut")}</row>`,
      notes: [{ kind: "BlankRows", rows: [3, 4], message: "Skipped 2 blank rows: rows 3 and 4." }]
    }
  ])(
    "$name",
    Effect.fnUntraced(function* ({ rows, notes }): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const chosen = yield* workbook({ codes: [], rows: `${headings}${first}${rows}` })
      const { end, starts } = yield* uploaded(chosen)
      expect(end).toEqual(UploadEnd.cases.Arrived.make({}))
      const received = yield* receivedOf(starts)
      expect(A.map(received.head.notes, ({ kind, rows, message }) => ({ kind, rows, message }))).toEqual(notes)
    })
  )
})
