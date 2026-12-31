/**
 * A file read on the device must be the file the online import reads: the same rows, notes, sheets and refusals. The
 * real worker module answers here through the browser's own copy between threads, and what it gives is compared with
 * the reader followed by the staging checks. A worker that answers out of order, or for another sheet, is scripted.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import { afterEach, vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import type { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import { stageTable, stagingProblem, stagingTextProblem } from "@inventory/catalog-domain/Staging/Staging.rules"
import { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"
import { readLocalFile } from "@inventory/catalog-web/Reading/LocalFile.rules"
import { ReadMessage } from "@inventory/catalog-web/Reading/Reader.rules"
import { readSpreadsheet } from "@inventory/catalog-web/Reading/Spreadsheet.rules"
import type { LocalFile } from "@inventory/catalog-web/Reading/values/LocalFile.value"
import { StagedRows } from "@inventory/catalog-web/Reading/values/StagedRows.value"
import { WorkbookDetails } from "@inventory/catalog-web/Reading/values/WorkbookDetails.value"
import { FileMoved } from "@inventory/client/File.browser"

import { csvCorpus } from "../csvCorpus.ts"
import { sample, textFile } from "../support/files.ts"
import { readBytes } from "../support/fixture.ts"
import type { ModuleNotLoaded } from "../support/promised.ts"
import { notLoaded } from "../support/promised.ts"
import { stage } from "../support/stage.ts"
import { built, text, workbookStart, worksheet } from "../xlsxCorpus.ts"
import { xlsxParityCases } from "../xlsxParityCases.ts"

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
    },
    say: (data: unknown) => tell(data)
  }
})

/** Start each worker the page asks for as `answer` says: the page's request in, its replies told to the page. */
const answering = (answer: (request: unknown) => void) =>
  vi.stubGlobal(
    "Worker",
    class {
      readonly onmessage = (event: { readonly data: unknown }) => {
        void event
      }
      postMessage(request: unknown) {
        threads.listen((data) => this.onmessage({ data }))
        answer(request)
      }
      terminate() {
        threads.listen(() => {})
      }
    }
  )
const useReader = () =>
  answering((data) => {
    O.map(A.last(threads.handlers).pipe(O.filter(P.isFunction)), (handler) => handler({ data }))
  })
const script = (messages: ReadonlyArray<ReadMessage>) => answering(() => A.forEach(messages, threads.say))
afterEach(() => vi.unstubAllGlobals())

const noSheet = O.none<string>()
const key = UploadKey.make("local")
const quiet = () => {}
/** A file, and the sheet to read of it. */
interface Chosen {
  readonly file: File
  readonly sheet: O.Option<string>
}
const local = ({ file, sheet }: Chosen) => readLocalFile({ file, sheet, key, onProgress: quiet })
const refused = (chosen: Chosen) => local(chosen).pipe(Effect.flip, Effect.orDie)
const refusal = (chosen: Chosen) => Effect.map(refused(chosen), ({ problem }) => problem)

/** What a read comes to, whichever way it was made: the head, the rows and the sheets, or the words of a refusal. */
const readLocally = (chosen: Chosen) =>
  local(chosen).pipe(
    Effect.mapBoth({
      onFailure: ({ problem }) => problem,
      onSuccess: ({ start, chunks, workbook }) => ({
        head: start.head,
        rowCount: start.rowCount,
        rows: A.flatMap(chunks, (chunk) => chunk.rows),
        workbook
      })
    }),
    Effect.result
  )
const stagedOf = (table: SpreadsheetTable) => {
  const { rows, ...head } = stageTable({ table })
  const workbook = SpreadsheetTable.Format.match({
    Csv: () => O.none<WorkbookDetails>(),
    Xlsx: ({ sheets, chosen }) => O.some(WorkbookDetails.make({ sheets, chosen }))
  })(table.format)
  return { head, rowCount: rows.length, rows, workbook }
}
const readOnline = ({ file, sheet }: Chosen) =>
  readSpreadsheet({ file, sheet, onProgress: quiet }).pipe(
    Effect.flatMap((table) => {
      const counts = { fileName: table.fileName, rowCount: table.rows.length, columnCount: table.columns.length }
      return stagingProblem(counts).pipe(
        O.orElse(() => stagingTextProblem(table)),
        O.match({ onNone: () => Effect.succeed(stagedOf(table)), onSome: Effect.fail })
      )
    }),
    Effect.result
  )

const bytesOf = (name: string) => readBytes(new URL(`../fixtures/spreadsheet/${name}`, import.meta.url))
const workbookFile = (name: string) => new File([bytesOf(name)], name)
const sheets = () => workbookFile("sheets.xlsx")

const corpus = [
  ...A.map(csvCorpus(readBytes), ({ name, bytes }) => ({ name, bytes: Effect.succeed(bytes), sheet: noSheet })),
  ...xlsxParityCases(bytesOf)
]

describe("a file read on the device is the file the online import reads", () => {
  it.effect.each(corpus)(
    "$name",
    Effect.fnUntraced(function* ({ name, bytes, sheet }): Effect.fn.Return<void> {
      useReader()
      const content = yield* bytes
      const input = { file: new File([new Uint8Array(content)], name), sheet }
      const offline = yield* readLocally(input)
      const online = yield* readOnline(input)
      expect(offline).toEqual(online)
    })
  )

  it.effect(
    "a workbook called .csv is read as the workbook it is, with a note",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RefusedFile> {
      useReader()
      const read = yield* local({ file: new File([bytesOf("sheets.xlsx")], "items.csv"), sheet: noSheet })
      expect(read.start.head.kind).toBe("Xlsx")
      expect(A.map(read.start.head.notes, (note) => note.kind)).toContain("WrongExtension")
    })
  )
})

describe("the sheets of a workbook", () => {
  const nameRead = (read: LocalFile) => O.map(read.workbook, ({ chosen }) => [chosen.name, chosen.reason])
  const itemCodes = (read: LocalFile) =>
    A.flatMap(read.chunks, ({ rows }) => A.map(rows, ({ cells }) => O.map(A.head(cells), (cell) => cell.text)))

  it.effect(
    "are listed with their rows and a suggestion, and the one asked for is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RefusedFile> {
      useReader()
      const first = yield* local({ file: sheets(), sheet: noSheet })
      const listed = O.map(first.workbook, (book) => A.map(book.sheets, (sheet) => [sheet.name, sheet.rowCount]))
      assertSome(listed, [
        ["Read me", 2],
        ["Empty", 0],
        ["Items", 7],
        ["Lookup", 8],
        ["Old prices", 2],
        ["Bay 2", 3]
      ])
      assertSome(nameRead(first), ["Items", "MostData"])
      const second = yield* local({ file: sheets(), sheet: O.some("Bay 2") })
      assertSome(nameRead(second), ["Bay 2", "ChosenByPerson"])
      assertSome(second.start.head.sheet, "Bay 2")
      expect(itemCodes(second)).not.toEqual(itemCodes(first))
      expect(second.start.rowCount).toBe(2)
    })
  )

  it.effect(
    "a name the file does not have is refused, never answered with another sheet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      useReader()
      const workbook = yield* refusal({ file: sheets(), sheet: O.some("Bay 3") })
      expect(workbook).toMatchObject({
        kind: "Unreadable",
        problem: '"sheets.xlsx" has no sheet named "Bay 3".',
        todo: "Choose the file again."
      })
      const csv = yield* refusal({ file: textFile("SKU,Item\nA-1,Bolt\n"), sheet: O.some("Items") })
      expect(csv.problem).toBe('"items.csv" has no sheet named "Items".')
    })
  )
})

describe("a sheet that is not there, in a workbook whose other sheet is refused", () => {
  const summary = (name: string) => ({ name, position: 1, visibility: "visible" as const, rowCount: 1 })
  const noRows = {
    kind: "Unreadable" as const,
    fileName: "sheets.xlsx",
    problem: "“Items” has no rows.",
    todo: "Fix it."
  }

  // Breaks when the refusal of the sheet the reader turned to is passed on: the person never asked for that one.
  it.effect.each([
    { asked: "Bay 3", says: '"sheets.xlsx" has no sheet named "Bay 3".' },
    { asked: "Items", says: "“Items” has no rows." }
  ])(
    "is told of the asked sheet: $asked",
    Effect.fnUntraced(function* ({ asked, says }): Effect.fn.Return<void> {
      script([ReadMessage.Refused({ problem: noRows, sheets: [summary("Items")] })])
      const told = yield* refused({ file: sheets(), sheet: O.some(asked) })
      expect(told.problem.problem).toBe(says)
      expect(O.map(told.sheets, (all) => all.length)).toEqual(O.some(1))
    })
  )
})

describe("a refused workbook lists its sheets, so another can be chosen", () => {
  const sheetNames = (refusal: RefusedFile) =>
    O.map(
      refusal.sheets,
      A.map(({ name }) => name)
    )
  const all = ["Read me", "Empty", "Items", "Lookup", "Old prices", "Bay 2"]

  it.effect.each([
    { refused: "the sheet read has no values", sheet: "Empty" },
    { refused: "the sheet asked for is not there", sheet: "Bay 3" }
  ])(
    "when $refused",
    Effect.fnUntraced(function* ({ sheet }): Effect.fn.Return<void> {
      useReader()
      const refusal = yield* refused({ file: sheets(), sheet: O.some(sheet) })
      assertSome(sheetNames(refusal), all)
    })
  )

  it.effect(
    "and a CSV or a damaged workbook lists none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      useReader()
      const csv = yield* refused({ file: textFile("SKU,Item\n"), sheet: noSheet })
      const damaged = yield* refused({
        file: new File([bytesOf("messy.xlsx").subarray(0, 3000)], "cut.xlsx"),
        sheet: noSheet
      })
      expect([csv.sheets, damaged.sheets]).toEqual([O.none(), O.none()])
    })
  )
})

describe("a file over a limit is refused with its reason", () => {
  const rowsOf = (count: number) =>
    `SKU,Item\n${A.join(
      A.makeBy(count, (n) => `A-${n},Bolt`),
      "\n"
    )}\n`
  interface Line {
    readonly row: number
    readonly code: string
    readonly item: string
  }
  const workbookWith = (lines: ReadonlyArray<Line>) => {
    const rows = A.map(
      lines,
      ({ code, item, row }) => `<row r="${row}">${text(`A${row}`, code)}${text(`B${row}`, item)}</row>`
    )
    const sheet = worksheet(A.join(rows, ""), "")
    return Effect.map(built({ ...workbookStart, sheet }), (bytes) => new File([new Uint8Array(bytes)], "items.xlsx"))
  }
  const itemsFrom = ({ from, count }: { readonly from: number; readonly count: number }) =>
    A.makeBy(count, (n) => ({ row: from + n, code: `A-${n}`, item: "Bolt" }))
  const workbookOf = (count: number) =>
    workbookWith([{ row: 1, code: "SKU", item: "Item" }, ...itemsFrom({ from: 2, count })])
  const wide = (count: number) =>
    `${A.join(
      A.makeBy(count, (n) => `Name ${n}`),
      ","
    )}\n${A.join(
      A.makeBy(count, (n) => `${n}`),
      ","
    )}\n`
  const long = Str.repeat(32_768)("x")
  // Each cell and heading is short enough to keep, and together those of one row are more than one stored value holds.
  const heavyRow = `${A.join(
    A.makeBy(50, (n) => `Name ${n}`),
    ","
  )}\n${A.join(
    A.makeBy(50, () => Str.repeat(32_000)("x")),
    ","
  )}\n`
  const headings = A.makeBy(50, (n) => `${n}${Str.repeat(32_000)("x")}`)
  const heavyHeadings = `${A.join(headings, ",")}\n${A.join(
    A.makeBy(50, (n) => `${n}`),
    ","
  )}\n`
  const padded = (size: number) => {
    const bytes = new Uint8Array(size)
    bytes.set(bytesOf("sheets.xlsx"))
    return bytes
  }

  it.effect.each([
    { over: "3,000 rows", text: rowsOf(3_001), problem: "has 3,001 rows. Up to 3,000 can be imported at a time." },
    { over: "200 columns", text: wide(201), problem: "has 201 columns." },
    { over: "a cell's length", text: `SKU,Item\nA-1,${long}\n`, problem: "has cells too long to store." },
    { over: "a heading's length", text: `SKU,${long}\nA-1,B\n`, problem: "has notes or headings too long to store." },
    { over: "one row's size", text: heavyRow, problem: "has cells too long to store." },
    { over: "a head's size", text: heavyHeadings, problem: "has notes or headings too long to store." }
  ])(
    "$over",
    Effect.fnUntraced(function* ({ text, problem }): Effect.fn.Return<void> {
      useReader()
      const refused = yield* refusal({ file: textFile(text), sheet: noSheet })
      expect(refused).toMatchObject({ kind: "TooLarge", problem: `"items.csv" ${problem}` })
    })
  )

  // Breaks when the heading or a blank row is counted as data, or a total row is not.
  it.effect.each([
    { file: "3,000 rows, a heading and a blank row", text: `${rowsOf(3_000)}\n\n`, rows: O.some(3_000) },
    { file: "2,999 rows and a total row", text: `${rowsOf(2_999)}Total,1\n`, rows: O.some(3_000) },
    { file: "3,000 rows and a total row", text: `${rowsOf(3_000)}Total,1\n`, rows: O.none() }
  ])(
    "counts the data rows of $file",
    Effect.fnUntraced(function* ({ text, rows }): Effect.fn.Return<void> {
      useReader()
      const read = yield* readLocally({ file: textFile(text), sheet: noSheet })
      expect(O.map(Result.getSuccess(read), ({ rowCount }) => rowCount)).toEqual(rows)
    })
  )

  // Breaks when a workbook is held to another limit than a CSV, or its refusal loses the count or the way on.
  it.effect(
    "3,000 rows of a workbook",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      useReader()
      const read = (count: number) =>
        workbookOf(count).pipe(Effect.flatMap((file) => readLocally({ file, sheet: noSheet })))
      const full = yield* read(3_000)
      expect(O.map(Result.getSuccess(full), ({ rowCount }) => rowCount)).toEqual(O.some(3_000))
      const over = yield* read(3_001)
      const refused = fileProblem.tooManyRows({
        fileName: "items.xlsx",
        sheet: O.some("Items"),
        rows: 3_001,
        limit: 3_000
      })
      expect(Result.getFailure(over)).toEqual(O.some(refused))
    })
  )

  // The list of sheets counts every row with a value and the limit only the rows under the heading. Breaks when the
  // two are taken for one: a list that closed off each sheet over 3,000 would close off one that can be imported.
  it.effect(
    "a sheet at the limit is listed with its title, heading and total among the rows, and is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RefusedFile> {
      useReader()
      // A title, a blank row, the heading, 2,999 items, a blank row and the total.
      const file = yield* workbookWith([
        { row: 1, code: "Stock of the north yard", item: "" },
        { row: 3, code: "SKU", item: "Item" },
        ...itemsFrom({ from: 4, count: 2_999 }),
        { row: 3_004, code: "Total", item: "2999" }
      ])
      const read = yield* local({ file, sheet: noSheet })
      const listed = O.map(read.workbook, (book) => A.map(book.sheets, ({ rowCount }) => rowCount))
      expect([read.start.rowCount, listed]).toEqual([3_000, O.some([3_002])])
    })
  )

  it.effect(
    "10 MiB of CSV, 3 MiB of workbook and 64 MiB once unpacked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      useReader()
      const csv = yield* refusal({ file: new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.csv"), sheet: noSheet })
      expect(csv.problem).toBe('"big.csv" is 10.0 MB, and files over 10.0 MB cannot be read here.')
      const workbook = yield* refusal({ file: new File([padded(3 * 1024 * 1024 + 1)], "big.xlsx"), sheet: noSheet })
      expect(workbook.problem).toBe('"big.xlsx" is 3.0 MB, and workbooks over 3.0 MB cannot be read here.')
      const bytes = yield* built({ ...workbookStart, sheet: Str.repeat(65 * 1024 * 1024)(" ") })
      const unpacked = yield* refusal({ file: new File([new Uint8Array(bytes)], "deep.xlsx"), sheet: noSheet })
      expect(unpacked.problem).toBe('"deep.xlsx" could not be read: it unpacks to more than 64 MB.')
    })
  )

  it.effect(
    "headings with no rows under them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      useReader()
      const refused = yield* refusal({ file: textFile("SKU,Item\n"), sheet: noSheet })
      expect(refused.problem).toBe('"items.csv" has column names but no rows under them.')
    })
  )
})

describe("a read that did not finish", () => {
  type Message<Tag extends ReadMessage["_tag"]> = Extract<ReadMessage, { readonly _tag: Tag }>
  interface Answers {
    readonly rows: StagedRows
    readonly begin: Message<"Head">
    readonly first: Message<"Chunk">
    readonly second: Message<"Chunk">
    readonly short: Message<"Chunk">
    readonly long: Message<"Chunk">
    readonly done: Message<"Done">
  }
  /** The reader's own answer for the clean sample, in two pieces, to be told wrongly. */
  const answers = Effect.fnUntraced(function* (): Effect.fn.Return<Answers, S.SchemaError> {
    const { rows, ...fields } = yield* stage(sample("items_clean.csv"))
    const head = yield* StagedHead.encodeEffect(StagedHead.make(fields))
    const encoded = yield* StagedRows.encodeEffect(rows)
    return {
      rows,
      begin: ReadMessage.Head({ head, chunkSizes: [10, 15], workbook: null }),
      first: ReadMessage.Chunk({ seq: 0, rows: A.take(encoded, 10) }),
      second: ReadMessage.Chunk({ seq: 1, rows: A.drop(encoded, 10) }),
      short: ReadMessage.Chunk({ seq: 0, rows: A.take(encoded, 9) }),
      long: ReadMessage.Chunk({ seq: 1, rows: A.drop(encoded, 9) }),
      done: ReadMessage.Done()
    }
  })

  it.effect(
    "gives the file only from every piece, in order and of the size announced",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | RefusedFile> {
      const { rows, begin, first, second, short, long, done } = yield* answers()
      const file = sample("items_clean.csv")
      const progress: Array<number> = []
      script([ReadMessage.Progress({ rowsRead: 25, rowsAbout: 25, exact: true }), begin, first, second, done])
      const onProgress = (said: { readonly rowsRead: number }) => progress.push(said.rowsRead)
      const read = yield* readLocalFile({ file, sheet: noSheet, key, onProgress })
      expect(progress).toEqual([25])
      expect(A.flatMap(read.chunks, (chunk) => chunk.rows)).toEqual(rows)
      expect(read.start).toMatchObject({ key: "local", rowCount: 25, chunkCount: 2 })
      const wrong = [
        [begin, second, first, done],
        [begin, first, done],
        [begin, first, first, done],
        [begin, short, long, done],
        [begin, begin, first, second, done],
        [first, begin, second, done],
        [done]
      ]
      for (const messages of wrong) {
        script(messages)
        const refused = yield* refusal({ file, sheet: noSheet })
        expect(refused).toMatchObject({
          kind: "Incomplete",
          problem: '"items_clean.csv" was not read completely.'
        })
      }
    })
  )

  // Breaks when either answer is taken for the end of the file, or loses its own words.
  it.effect.each([
    {
      ends: FileMoved.encodeEffect(FileMoved.fromCause([])).pipe(Effect.map((error) => ReadMessage.Moved({ error }))),
      problem: "The file changed while it was being read."
    },
    {
      ends: Effect.succeed(ReadMessage.Crashed({ message: "The reader stopped.", cause: [] })),
      problem: "The reader stopped."
    }
  ])(
    "gives nothing of a file whose read stopped halfway: $problem",
    Effect.fnUntraced(function* ({ ends, problem }): Effect.fn.Return<void, S.SchemaError> {
      const { begin, first } = yield* answers()
      const last = yield* ends
      script([begin, first, last])
      const stopped = yield* refused({ file: sample("items_clean.csv"), sheet: noSheet })
      expect(stopped.problem).toMatchObject({ kind: "Unreadable", problem, todo: "Choose the file again." })
      assertNone(stopped.sheets)
    })
  )

  it.effect(
    "refuses an answer whose rows came from another sheet than the one asked for or listed as read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | RefusedFile> {
      const { begin, first, second, done } = yield* answers()
      const from = ({ sheet, chosen }: { readonly sheet: string; readonly chosen: string }) => [
        ReadMessage.Head({
          head: { ...begin.head, kind: "Xlsx", sheet },
          chunkSizes: begin.chunkSizes,
          workbook: {
            sheets: [{ name: chosen, position: 1, visibility: "visible", rowCount: 26 }],
            chosen: { name: chosen, position: 1, sheetCount: 1, reason: "ChosenByPerson", explanation: "Chosen." }
          }
        }),
        first,
        second,
        done
      ]
      const file = sheets()
      script(from({ sheet: "Stock", chosen: "Stock" }))
      const read = yield* local({ file, sheet: O.some("Stock") })
      assertSome(read.start.head.sheet, "Stock")
      const other = yield* refusal({ file, sheet: O.some("Bay 2") })
      expect(other.problem).toBe('"sheets.xlsx" has no sheet named "Bay 2".')
      script(from({ sheet: "Stock", chosen: "Bay 2" }))
      const mixed = yield* refusal({ file, sheet: O.some("Stock") })
      expect(mixed.kind).toBe("Incomplete")
    })
  )
})

describe("the words for a missing file of the app and for a damaged workbook", () => {
  const damaged = () => new File([bytesOf("messy.xlsx").subarray(0, 3000)], "cut.xlsx")

  it.effect(
    "a damaged workbook is said to be damaged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      useReader()
      const refused = yield* refusal({ file: damaged(), sheet: noSheet })
      expect(refused).toMatchObject({
        kind: "Unreadable",
        problem: '"cut.xlsx" could not be read: it looks damaged or incomplete.',
        todo: "Open it in Excel and save it again, or save it as CSV UTF-8."
      })
    })
  )

  it.effect(
    "a workbook reader that is not on the device asks to prepare again, and a CSV still opens",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ModuleNotLoaded | RefusedFile> {
      vi.resetModules()
      vi.doMock("../../src/Reading/Xlsx.rules.ts", () =>
        throwInTest(new DOMException("Failed to fetch dynamically imported module", "NetworkError"))
      )
      yield* Effect.tryPromise({
        try: () => import("../../src/Reading/Reader.main.ts"),
        catch: notLoaded("../../src/Reading/Reader.main.ts")
      })
      useReader()
      const refused = yield* refusal({ file: sheets(), sheet: noSheet })
      // The next read starts the worker as built again.
      vi.doUnmock("../../src/Reading/Xlsx.rules.ts")
      expect(refused).toMatchObject({
        kind: "Unreadable",
        problem: "The file reader could not load.",
        todo: "Reconnect and prepare offline access again."
      })
      const csv = yield* local({ file: textFile("SKU,Item\nA-1,Bolt\n"), sheet: noSheet })
      expect(csv.start.rowCount).toBe(1)
    })
  )
})
