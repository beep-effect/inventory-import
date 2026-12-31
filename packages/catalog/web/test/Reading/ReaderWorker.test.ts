/**
 * The reader worker tells the page how a read went, and a failure crosses whole. The claims that would hurt most if
 * wrong: a crash in the reader leaves no record (its cause must cross with its stack, for the page to write it), a
 * chunk of the reader's code that did not load after a deploy reads as a bug, and a file moved on disk after it was
 * chosen reads as a bug. The worker runs here as the browser runs it: its module sets `self.onmessage`, and what it posts
 * is what the page would receive.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { throwInTest } from "@beep/test-throw"

import { LongPart, fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { ReadMessage, isLast, throttleProgress } from "@inventory/catalog-web/Reading/Reader.rules"
import type { ReadRequest } from "@inventory/catalog-web/Reading/values/ReadRequest.value"
import { ReaderCause } from "@inventory/catalog-web/Reading/values/ReaderCause.value"
import { ReaderReply } from "@inventory/catalog-web/Reading/values/ReaderReply.value"
import { StagedRows } from "@inventory/catalog-web/Reading/values/StagedRows.value"
import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { FileMoved } from "@inventory/client/File.browser"

import { readBytes } from "../support/fixture.ts"
import { ModuleNotLoaded, notLoaded } from "../support/promised.ts"
import { built, text, workbookStart, worksheet } from "../xlsxCorpus.ts"

// The worker's global scope: what it posts is what the page would receive, and each handler its module sets is kept.
const scope = vi.hoisted(() => {
  const posted: Array<ReadMessage> = []
  const handlers: Array<unknown> = []
  let onPosted = (_message: ReadMessage): void => {}
  const fake = {
    postMessage: (message: ReadMessage) => {
      posted.push(message)
      onPosted(message)
    },
    set onmessage(handler: unknown) {
      handlers.push(handler)
    }
  }
  Object.assign(globalThis, { self: fake })
  return {
    posted,
    handlers,
    listen: (notify: (message: ReadMessage) => void) => {
      onPosted = notify
    }
  }
})

/**
 * What the CSV reader's chunk does when it is fetched: load as built, not load (a deploy replaced it), or break while it
 * reads (a bug).
 */
const CsvChunk = LiteralKit(["Built", "Missing", "Broken"])
type CsvChunk = typeof CsvChunk.Type

/** What the platform hands back when it fails: a body whose stream fails with `reason`, so reading it rejects. */
const failing = (reason: unknown) =>
  new Response(new ReadableStream({ start: (controller) => controller.error(reason) }))

/** Starts a fresh worker with the CSV chunk as `csv` says, hands it `file`, and answers what it posted but progress. */
const readIn = Effect.fn("test.readIn")(function* (input: {
  readonly csv: CsvChunk
  readonly file: File
  readonly request?: unknown
}): Effect.fn.Return<ReadonlyArray<ReadMessage>, ModuleNotLoaded> {
  scope.posted.length = 0
  vi.resetModules()
  if (CsvChunk.is.Built(input.csv)) vi.doUnmock("../../src/Reading/Csv.rules.ts")
  // The CSV chunk as the worker meets it when it did not load or breaks: `SpreadsheetReader.rules.ts` takes `readCsv`.
  else if (CsvChunk.is.Missing(input.csv))
    // Asking for the chunk rejects, as a failed fetch does.
    vi.doMock("../../src/Reading/Csv.rules.ts", () =>
      throwInTest(new DOMException("Failed to fetch dynamically imported module", "NetworkError"))
    )
  else
    vi.doMock("../../src/Reading/Csv.rules.ts", () => ({
      readCsv: () => Effect.die(new DOMException("The reader broke on a cell", "InvalidStateError"))
    }))
  yield* Effect.tryPromise({
    try: () => import("../../src/Reading/Reader.main.ts"),
    catch: notLoaded("../../src/Reading/Reader.main.ts")
  })
  const request: ReadRequest.Encoded = { file: input.file, sheet: null }
  const onmessage = A.last(scope.handlers).pipe(O.filter(P.isFunction))
  assertTrue(O.isSome(onmessage), "the worker's module set no self.onmessage")
  const finished = yield* Deferred.make<void>()
  scope.listen((message) => {
    if (isLast(message)) Deferred.doneUnsafe(finished, Effect.void)
  })
  onmessage.value({ data: "request" in input ? input.request : request })
  yield* Deferred.await(finished)
  return A.filter(scope.posted, (message): message is ReadMessage => !ReadMessage.$is("Progress")(message))
})

/** The one message the worker posted, which must be of `tag`. */
const onlyOne = <Tag extends ReadMessage["_tag"]>(input: {
  readonly said: ReadonlyArray<ReadMessage>
  readonly tag: Tag
}) => {
  const first = A.head(A.filter(input.said, ReadMessage.$is(input.tag)))
  assertTrue(input.said.length === 1 && O.isSome(first), `expected one ${input.tag}, got ${input.said.length} messages`)
  return first.value
}

const csvFile = () => new File(["SKU,Item\nBRK-040,Steel bracket\n"], "items.csv")

describe("the reader worker", () => {
  it.effect(
    "says to choose the selected file again when the request has no filename",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ModuleNotLoaded> {
      const messages = yield* readIn({ csv: "Built", file: new File([], "unused.csv"), request: null })
      expect(A.map(A.filter(messages, ReadMessage.$is("Crashed")), (message) => message.message)).toEqual([
        "We couldn’t open the selected file. Choose it again."
      ])
    })
  )

  it.effect(
    "posts the decoded head and one row of the CSV in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ModuleNotLoaded> {
      const said = yield* readIn({ csv: "Built", file: csvFile() })
      const [headMessage, chunkMessage, done] = said
      assertTrue(ReadMessage.$is("Head")(headMessage), "expected the staged head")
      assertTrue(ReadMessage.$is("Chunk")(chunkMessage), "expected a staged chunk")
      expect(ReadMessage.$is("Done")(done)).toBe(true)
      expect(said).toHaveLength(3)
      // Its progress reaches the page too, posted by the same worker before the head.
      expect(ReadMessage.$is("Progress")(scope.posted[0])).toBe(true)
      const head = yield* StagedHead.decodeEffect(headMessage.head)
      const rows = yield* StagedRows.decodeEffect(chunkMessage.rows)
      expect(head.fileName).toBe("items.csv")
      expect(A.map(head.columns, (column) => column.label)).toEqual(["SKU", "Item"])
      expect(headMessage.chunkSizes).toEqual([1])
      expect(chunkMessage.seq).toBe(0)
      expect(rows).toEqual([
        {
          rowNumber: 2,
          cells: [
            { text: "BRK-040", shown: O.none() },
            { text: "Steel bracket", shown: O.none() }
          ]
        }
      ])
    })
  )

  it.effect(
    "tells the person to shorten an oversized cell without posting any rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ModuleNotLoaded> {
      const text = Str.repeat(32_767)("x")
      const csv = (description: string) => new File([`SKU,Item\nBRK-040,${description}\n`], "items.csv")
      const accepted = yield* readIn({ csv: "Built", file: csv(text) })
      expect(accepted).toHaveLength(3)
      expect(ReadMessage.$is("Head")(accepted[0])).toBe(true)
      expect(ReadMessage.$is("Chunk")(accepted[1])).toBe(true)
      expect(ReadMessage.$is("Done")(accepted[2])).toBe(true)

      const said = yield* readIn({ csv: "Built", file: csv(`${text}x`) })
      expect(onlyOne({ said, tag: "Refused" }).problem).toEqual({
        kind: "TooLarge",
        fileName: "items.csv",
        problem: '"items.csv" has cells too long to store.',
        todo: "Shorten the longest descriptions and choose it again."
      })
    })
  )

  // Breaks when rows are cut by 500 alone: each of these is short, and 500 of them are too long for one stored value.
  it.effect.each([
    { name: "200 filled columns", columns: 200, cell: "4821", count: 700 },
    { name: "characters of three bytes", columns: 2, cell: Str.repeat(1_000)("€"), count: 500 }
  ])(
    "reads rows of $name into more pieces, every row once and in order",
    Effect.fnUntraced(function* ({ columns, cell, count }): Effect.fn.Return<void, S.SchemaError | ModuleNotLoaded> {
      const headings = A.join(
        A.makeBy(columns, (index) => `Column ${index + 1}`),
        ","
      )
      const line = A.join(
        A.makeBy(columns, () => cell),
        ","
      )
      const file = new File([`${headings}\n${Str.repeat(count)(`${line}\n`)}`], "filled.csv")
      const said = yield* readIn({ csv: "Built", file })
      const heads = A.filter(said, ReadMessage.$is("Head"))
      const chunks = A.filter(said, ReadMessage.$is("Chunk"))
      expect(said).toHaveLength(1 + chunks.length + 1)
      expect(A.every(chunks, (chunk) => chunk.rows.length < 500)).toBe(true)
      expect(A.map(heads, ({ chunkSizes }) => chunkSizes)).toEqual([A.map(chunks, (chunk) => chunk.rows.length)])
      expect(A.map(chunks, ({ seq }) => seq)).toEqual(A.makeBy(chunks.length, (index) => index))
      const rows = yield* StagedRows.decodeEffect(A.flatMap(chunks, (chunk) => chunk.rows))
      expect(A.map(rows, ({ rowNumber }) => rowNumber)).toEqual(A.makeBy(count, (index) => index + 2))
      expect(
        A.every(rows, ({ cells }) => cells.length === columns && A.every(cells, ({ text }) => text === cell))
      ).toBe(true)
    })
  )

  it.effect(
    "tells the person to shorten the cells of one row that alone is too long to store",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ModuleNotLoaded> {
      const columns = 47
      const line = (cell: string) =>
        A.join(
          A.makeBy(columns, (index) => `${cell}${index}`),
          ","
        )
      const file = new File([`${line("Column ")}\n${line("1")}\n${line(Str.repeat(32_000)("x"))}\n`], "items.csv")
      const said = yield* readIn({ csv: "Built", file })
      expect(onlyOne({ said, tag: "Refused" }).problem).toEqual({
        kind: "TooLarge",
        fileName: "items.csv",
        problem: '"items.csv" has cells too long to store.',
        todo: "Shorten the longest descriptions and choose it again."
      })
    })
  )

  it.effect(
    "tells the person to shorten an oversized heading without posting any rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ModuleNotLoaded> {
      const heading = Str.repeat(32_767)("x")
      const csv = (label: string) => new File([`SKU,${label}\nBRK-040,Steel bracket\n`], "items.csv")
      const accepted = yield* readIn({ csv: "Built", file: csv(heading) })
      expect(accepted).toHaveLength(3)
      expect(ReadMessage.$is("Head")(accepted[0])).toBe(true)
      expect(ReadMessage.$is("Chunk")(accepted[1])).toBe(true)
      expect(ReadMessage.$is("Done")(accepted[2])).toBe(true)

      const said = yield* readIn({ csv: "Built", file: csv(`${heading}x`) })
      expect(onlyOne({ said, tag: "Refused" }).problem).toEqual({
        kind: "TooLarge",
        fileName: "items.csv",
        problem: '"items.csv" has notes or headings too long to store.',
        todo: "Shorten the column names and choose it again."
      })
    })
  )

  // Breaks when one of the refusals of long text is said of the whole workbook: another sheet may be fine.
  it.effect.each([
    {
      over: "a heading's length",
      heading: Str.repeat(32_767)("x"),
      columns: 2,
      cell: "1",
      part: LongPart.Enum.Headings
    },
    { over: "a head's size", heading: Str.repeat(32_000)("x"), columns: 47, cell: "1", part: LongPart.Enum.Headings },
    { over: "one row's size", heading: "SKU", columns: 47, cell: Str.repeat(32_000)("x"), part: LongPart.Enum.Cells }
  ])(
    "names the sheet that is over $over",
    Effect.fnUntraced(function* ({ heading, columns, cell, part }): Effect.fn.Return<void, ModuleNotLoaded> {
      const line = ({ row, value }: { readonly row: number; readonly value: string }) =>
        `<row r="${row}">${A.join(
          A.makeBy(columns, () => `<c t="inlineStr"><is><t>${value}</t></is></c>`),
          ""
        )}</row>`
      const bytes = yield* built({
        ...workbookStart,
        sheet: worksheet(line({ row: 1, value: heading }) + line({ row: 2, value: cell }), "")
      })
      const file = new File([new Uint8Array(bytes)], "stock.xlsx")
      const said = yield* readIn({ csv: "Built", file })
      const { kind, fileName, problem, todo } = fileProblem.tooLong({
        fileName: "stock.xlsx",
        sheet: O.some("Items"),
        part
      })
      expect(onlyOne({ said, tag: "Refused" }).problem).toEqual({ kind, fileName, problem, todo })
    })
  )

  // Breaks when only the characters of the head are counted: these headings hold a third of the characters allowed.
  it.effect(
    "measures the headings in bytes, and refuses more of them than one stored value holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ModuleNotLoaded> {
      const csv = (count: number) => {
        const headings = A.makeBy(count, (index) => `Note ${index} ${Str.repeat(32_000)("€")}`)
        const cells = A.makeBy(count, () => "1")
        return new File([`SKU,${A.join(headings, ",")}\nBRK-040,${A.join(cells, ",")}\n`], "items.csv")
      }
      const accepted = yield* readIn({ csv: "Built", file: csv(19) })
      expect(accepted).toHaveLength(3)
      const said = yield* readIn({ csv: "Built", file: csv(21) })
      expect(onlyOne({ said, tag: "Refused" }).problem).toEqual({
        kind: "TooLarge",
        fileName: "items.csv",
        problem: '"items.csv" has notes or headings too long to store.',
        todo: "Shorten the column names and choose it again."
      })
    })
  )

  it.effect(
    "keeps the headings and rows when a duplicate-heading warning abbreviates a name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ModuleNotLoaded> {
      const heading = Str.repeat(4100)("x")
      const file = new File([`SKU,${heading},${heading}\nBRK-040,Steel bracket,One\n`], "items.csv")
      const [headMessage, chunkMessage, done] = yield* readIn({ csv: "Built", file })
      assertTrue(ReadMessage.$is("Head")(headMessage), "expected the staged head")
      expect(ReadMessage.$is("Chunk")(chunkMessage)).toBe(true)
      expect(ReadMessage.$is("Done")(done)).toBe(true)

      const head = yield* StagedHead.decodeEffect(headMessage.head)
      expect(A.map(head.columns, (column) => column.label)).toEqual(["SKU", heading, `${heading} (column C)`])
      const duplicate = A.findFirst(head.notes, (note) => note.kind === "DuplicateHeader")
      assertSome(
        O.map(duplicate, ({ message }) => [
          Str.includes('..." (columns B and C)')(message),
          Str.includes(heading)(message)
        ]),
        [true, false]
      )
    })
  )

  it.effect(
    "refuses a CSV with headers and no rows before sending a head or chunk",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ModuleNotLoaded> {
      const said = yield* readIn({ csv: "Built", file: new File(["SKU,Item\n"], "headers.csv") })
      const { kind, fileName, problem, todo } = fileProblem.noRows({ fileName: "headers.csv", sheet: O.none() })
      const refused = onlyOne({ said, tag: "Refused" })
      expect(refused.problem).toEqual({ kind, fileName, problem, todo })
      // A CSV has no sheets to list.
      expect(refused).not.toHaveProperty("sheets")
    })
  )

  it.effect.each([
    {
      name: "a sheet with no values",
      file: Effect.succeed(
        new File([readBytes(new URL("../fixtures/spreadsheet/sheets.xlsx", import.meta.url))], "sheets.xlsx")
      ),
      sheet: "Empty",
      problem: '"sheets.xlsx" has no values in the sheet "Empty".',
      sheets: ["Read me 2", "Empty 0", "Items 7", "Lookup 8", "Old prices 2", "Bay 2 3"]
    },
    {
      name: "a sheet staging refuses",
      file: Effect.map(
        built({ ...workbookStart, sheet: worksheet(`<row r="1">${text("A1", "SKU")}${text("B1", "Item")}</row>`, "") }),
        (bytes) => new File([new Uint8Array(bytes)], "headings.xlsx")
      ),
      sheet: null,
      problem: 'The sheet "Items" of "headings.xlsx" has column names but no rows under them.',
      sheets: ["Items 1"]
    },
    {
      // Breaks when the sentence is of the whole workbook: its first sheet has rows.
      name: "the empty one of two sheets",
      file: Effect.map(
        built({
          ...workbookStart,
          sheet: worksheet(
            `<row r="1">${text("A1", "SKU")}${text("B1", "Item")}</row>` +
              `<row r="2">${text("A2", "BRK-040")}${text("B2", "Steel bracket")}</row>`,
            ""
          ),
          others: [
            {
              name: "Archive",
              xml: worksheet(`<row r="1">${text("A1", "SKU")}${text("B1", "Item")}</row>`, "")
            }
          ]
        }),
        (bytes) => new File([new Uint8Array(bytes)], "stock.xlsx")
      ),
      sheet: "Archive",
      problem: 'The sheet "Archive" of "stock.xlsx" has column names but no rows under them.',
      sheets: ["Items 2", "Archive 1"]
    }
  ])(
    "refuses $name with the workbook's sheets, which the page reads after the copy between threads",
    Effect.fnUntraced(function* ({ file, sheet, problem, sheets }): Effect.fn.Return<void, ModuleNotLoaded> {
      const chosen = yield* file
      const said = yield* readIn({ csv: "Built", file: chosen, request: { file: chosen, sheet } })
      const refused = onlyOne({ said, tag: "Refused" })
      expect(refused.problem.problem).toBe(problem)
      expect(refused.problem.todo).toBe("Choose the sheet or file that holds the rows to import.")
      const reply = ReaderReply.decodeUnknownOption(structuredClone(refused))
      const listed = reply.pipe(
        O.filter(ReadMessage.$is("Refused")),
        O.flatMap((message) => O.fromUndefinedOr(message.sheets))
      )
      assertSome(
        O.map(listed, (list) => A.map(list, ({ name, rowCount }) => `${name} ${rowCount}`)),
        sheets
      )
    })
  )

  it.effect(
    "says a file moved on disk after it was chosen as the file's own, never a crash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ModuleNotLoaded> {
      const gone = Object.assign(new File(["SKU\n"], "items.csv"), {
        arrayBuffer: () =>
          failing(new DOMException("The requested file could not be read", "NotReadableError")).arrayBuffer()
      })
      const said = yield* readIn({ csv: "Built", file: gone })
      const moved = yield* FileMoved.decodeEffect(onlyOne({ said, tag: "Moved" }).error)
      assertTrue(FileMoved.is(moved))
    })
  )

  it.effect(
    "says a chunk of its code that did not load as a newer version, never a crash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ModuleNotLoaded> {
      const said = yield* readIn({ csv: "Missing", file: csvFile() })
      const outdated = yield* ChunkNotLoaded.decodeEffect(onlyOne({ said, tag: "Outdated" }).error)
      assertTrue(ChunkNotLoaded.is(outdated))
    })
  )

  it.effect(
    "sends a crash with its whole cause and the stack, for the page's one record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ModuleNotLoaded> {
      const said = yield* readIn({ csv: "Broken", file: csvFile() })
      const crashed = onlyOne({ said, tag: "Crashed" })
      const crash = yield* ReaderCause.decodeEffect(crashed.cause)
      const pretty = Cause.pretty(crash)
      expect(Cause.hasDies(crash)).toBe(true)
      expect(pretty).toContain("The reader broke on a cell")
      // The stack crossed: the frames of where it broke, not only its message.
      expect(pretty).toMatch(/\n\s+at /)
      // The person still reads the reader's sentence, never the defect's text.
      expect(crashed.message).toBe(
        '"items.csv" could not be read. Try again, and reload the page if it keeps happening.'
      )
    })
  )
})

it.effect(
  "posts progress immediately, every fifty milliseconds, and whenever the count is exact",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const clock = yield* Clock.Clock
    const posted: Array<ReadMessage> = []
    const report = throttleProgress({
      sample: () => clock.monotonicTimeNanosUnsafe(),
      post: (message) => posted.push(message)
    })
    report({ rowsRead: 1, rowsAbout: 4, exact: false })
    yield* TestClock.adjust(Duration.millis(49))
    report({ rowsRead: 2, rowsAbout: 4, exact: false })
    yield* TestClock.adjust(Duration.millis(1))
    report({ rowsRead: 3, rowsAbout: 4, exact: false })
    report({ rowsRead: 4, rowsAbout: 4, exact: true })
    expect(posted).toEqual([
      ReadMessage.Progress({ rowsRead: 1, rowsAbout: 4, exact: false }),
      ReadMessage.Progress({ rowsRead: 3, rowsAbout: 4, exact: false }),
      ReadMessage.Progress({ rowsRead: 4, rowsAbout: 4, exact: true })
    ])
  })
)
