/**
 * The facade of the package: an .xlsx workbook read from bytes into one model with its findings, written back by
 * value, and the whole round trip as one `effect/Schema` codec. The engine is in `internal/` and hands findings
 * back as data; only this file builds the two errors.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { constUndefined, dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { MAX_COLUMN, MAX_ROW } from "./XlsxAddress.schema.ts"
import { XlsxBlank, XlsxCell, XlsxText, XlsxValue } from "./XlsxCell.schema.ts"
import type { XlsxContainer, XlsxFatal, XlsxWarning } from "./XlsxDiagnostic.schema.ts"
import { InvalidOptions, MalformedPart, MissingPart } from "./XlsxDiagnostic.schema.ts"
import { XlsxParseError, XlsxStringifyError } from "./XlsxError.errors.ts"
import { XlsxCodecOptions, XlsxReadOptions, XlsxSheetChoice, XlsxWriteOptions } from "./XlsxOptions.schema.ts"
import { XlsxOutline, XlsxRead, XlsxSheetOutline } from "./XlsxRead.schema.ts"
import type { XlsxSheetName } from "./XlsxWorkbook.schema.ts"
import {
  XlsxRow,
  XlsxSheetCount,
  XlsxSheetInfo,
  XlsxSheetNameKey,
  XlsxWorkbook,
  XlsxWorksheet,
  findSheetByName
} from "./XlsxWorkbook.schema.ts"
import { bodiesOf, sniffContainer, stop } from "./internal/container.ts"
import { $I } from "./internal/identity.ts"
import { eventsOf } from "./internal/ooxml.ts"
import type { ReadRow } from "./internal/sheet.ts"
import { SheetLayout, SheetReader, toRow } from "./internal/sheet.ts"
import type { Opened, SheetEntry } from "./internal/workbookPart.ts"
import { open } from "./internal/workbookPart.ts"
import { archiveOf, partsOf } from "./internal/writer.ts"

type ReadOptions = XlsxCodecOptions["read"]
type WriteOptions = XlsxCodecOptions["write"]
type CodecOptions = XlsxCodecOptions | { readonly read: ReadOptions; readonly write: WriteOptions }

/**
 * One row of a sheet under its first row's headings: each heading an own property, each value what the cell holds.
 *
 * @category models
 */
export type XlsxRecord = { readonly [heading: string]: XlsxValue }

/**
 * A codec bound to a target schema, with its two directions as functions.
 *
 * @category models
 */
export interface XlsxBoundCodec<T> {
  readonly schema: S.Codec<T, Uint8Array>
  readonly decode: (bytes: Uint8Array) => Effect.Effect<T, S.SchemaError>
  readonly encode: (value: T) => Effect.Effect<Uint8Array, S.SchemaError>
}

const byNumber = Order.mapInput(Order.Number, (row: ReadRow) => row.number)

/** The rows of a sheet in rising order with no number twice, whatever order the file wrote them in. */
const settled: {
  (unordered: boolean): (rows: ReadonlyArray<ReadRow>) => ReadonlyArray<ReadRow>
  (rows: ReadonlyArray<ReadRow>, unordered: boolean): ReadonlyArray<ReadRow>
} = dual(2, (rows: ReadonlyArray<ReadRow>, unordered: boolean): ReadonlyArray<ReadRow> =>
  unordered ? A.dedupeAdjacentWith(A.sort(rows, byNumber), (a, b) => a.number === b.number) : rows
)

const readerOf: {
  (opened: Opened): (entry: SheetEntry) => SheetReader
  (entry: SheetEntry, opened: Opened): SheetReader
} = dual(
  2,
  (entry: SheetEntry, opened: Opened): SheetReader =>
    new SheetReader({
      sheet: entry.name,
      path: entry.path,
      styles: opened.styles,
      strings: opened.strings,
      date1904: opened.dateSystem === "Date1904",
      limits: opened.limits
    })
)

/** Why a read stopped, with the oddities read past before it did, in the order of the sheets. */
interface Stopped {
  readonly fatal: XlsxFatal
  readonly warnings: ReadonlyArray<XlsxWarning>
}

/** A stop before any sheet was read: nothing was read past. */
const alone = (fatal: XlsxFatal): Stopped => ({ fatal, warnings: [] })

/**
 * The read options, held to the bounds `XlsxReadOptions` sets before any cap is taken from them: options built
 * without the schema (from JavaScript, or a cast) are refused with `InvalidOptions`, never read past their bounds.
 */
const checkedOptions = (options: AnyReadOptions): Effect.Effect<ReadOptions, XlsxFatal> =>
  XlsxReadOptions.Decoded.is(options) ? Effect.succeed(options) : Effect.fail(stop(InvalidOptions.make({})))

interface SheetRead {
  readonly reader: SheetReader
  readonly finished: O.Option<{
    readonly rows: ReadonlyArray<ReadRow>
    readonly layout: ReturnType<SheetReader["finish"]>
  }>
}

/** Reads the XML of the wanted sheets in one pass over the archive, keeping their rows when asked to. */
const readSheets = Effect.fnUntraced(function* (input: {
  readonly opened: Opened
  readonly wanted: ReadonlyArray<SheetEntry>
  readonly keep: boolean
}): Effect.fn.Return<HashMap.HashMap<string, SheetRead>, Stopped> {
  const { opened, keep } = input
  const readers = yield* Effect.reduce(
    input.wanted,
    () => HashMap.empty<string, SheetReader>(),
    (reads, entry) =>
      Effect.suspend(() => {
        // Two selected sheets sharing a part would show the same rows under both names.
        // decision: 2026-12-01-a-cell-the-readers-cannot-read-faithfully-is-unreadable-with-its-reason
        if (HashMap.has(reads, entry.path)) {
          return Effect.fail(
            alone(stop(MalformedPart.make({ path: Str.slice(0, 1024)(entry.path), problem: "SharedBySheets" })))
          )
        }
        return reads.pipe(HashMap.set(entry.path, readerOf(entry, opened)), Effect.succeed)
      })
  )
  const parts = yield* bodiesOf({ bytes: opened.bytes, wanted: (path) => HashMap.has(readers, path) }).pipe(
    Stream.filterMap(
      Filter.fromPredicateOption((part) =>
        readers.pipe(
          HashMap.get(part.path),
          O.map((reader) => ({ part, reader }))
        )
      )
    ),
    Stream.mapEffect(({ part, reader }) =>
      eventsOf({ path: part.path, body: part.body, cellChars: opened.limits.maxCellChars }).pipe(
        Stream.chunks,
        Stream.mapEffect((events) =>
          Effect.suspend(() => {
            const rows = A.flatMap(events, (event) => {
              const rows = reader.push(event)
              return keep ? rows : []
            })
            return O.isSome(reader.failed) ? Effect.fail(reader.failed.value) : Effect.succeed(rows)
          })
        ),
        Stream.flattenIterable,
        Stream.runCollect,
        Effect.map((rows) => [part.path, { rows, layout: reader.finish() }] as const)
      )
    ),
    Stream.runCollect,
    // What each sheet's reader read past before the stop goes with it, in the order of the sheets.
    Effect.mapError((fatal): Stopped => ({
      fatal,
      warnings: A.flatMap(input.wanted, (entry) =>
        readers.pipe(
          HashMap.get(entry.path),
          O.match({
            onNone: A.empty<XlsxWarning>,
            onSome: (reader) => A.fromIterable(reader.warnings)
          })
        )
      )
    }))
  )
  const finished = HashMap.fromIterable(parts)
  return HashMap.map(readers, (reader, path) => ({ reader, finished: HashMap.get(finished, path) }))
})

const chosen: {
  (options: ReadOptions): (opened: Opened) => ReadonlyArray<SheetEntry>
  (opened: Opened, options: ReadOptions): ReadonlyArray<SheetEntry>
} = dual(2, (opened: Opened, options: ReadOptions): ReadonlyArray<SheetEntry> =>
  XlsxSheetChoice.match(options.sheets, {
    All: () => opened.sheets,
    First: () => A.take(opened.sheets, 1),
    Named: (choice) => {
      const names = MutableHashSet.fromIterable(A.map(choice.names, (name) => XlsxSheetNameKey.decodeOption(name)))
      return A.filter(opened.sheets, (sheet) => MutableHashSet.has(names, XlsxSheetNameKey.decodeOption(sheet.name)))
    }
  })
)

const infoOf: {
  (layout: O.Option<ReturnType<SheetReader["finish"]>>): (entry: SheetEntry) => XlsxSheetInfo
  (entry: SheetEntry, layout: O.Option<ReturnType<SheetReader["finish"]>>): XlsxSheetInfo
} = dual(2, (entry: SheetEntry, layout: O.Option<ReturnType<SheetReader["finish"]>>): XlsxSheetInfo =>
  XlsxSheetInfo.make({
    name: entry.name,
    state: entry.state,
    declared: O.flatMap(layout, (found) => found.declared)
  })
)

/**
 * A read put together as plain data, checked once with every check of `XlsxRead`, its rows' and its cells'. The
 * reader built each part within its bounds, so a refusal is the reader's own fault: a defect, as a checked `make`'s was.
 */
const readOf = (plain: unknown): Effect.Effect<XlsxRead> =>
  XlsxRead.Decoded.decodeUnknownEffect(plain).pipe(Effect.catchTag("SchemaError", Effect.die))

const readWorkbook: {
  (options: AnyReadOptions): (bytes: Uint8Array) => Effect.Effect<XlsxRead, Stopped>
  (bytes: Uint8Array, options: AnyReadOptions): Effect.Effect<XlsxRead, Stopped>
} = dual(
  2,
  Effect.fnUntraced(function* (bytes: Uint8Array, given: AnyReadOptions): Effect.fn.Return<XlsxRead, Stopped> {
    const options = yield* Effect.mapError(checkedOptions(given), alone)
    const opened = yield* Effect.mapError(open({ bytes, limits: options.limits }), alone)
    const wanted = chosen(opened, options)
    const reads = yield* readSheets({ opened, wanted, keep: true })
    const readSheetsInOrder = A.map(opened.sheets, (entry) => {
      // A sheet not chosen has no read of its own, even when a chosen one reads the same part.
      const read = A.contains(wanted, entry) ? HashMap.get(reads, entry.path) : O.none()
      const finished = O.flatMap(read, (found) => found.finished)
      const layout = O.map(finished, (found) => found.layout)
      return {
        sheet: {
          info: infoOf(entry, layout),
          rows: O.match(finished, {
            onNone: A.empty<ReadRow>,
            onSome: ({ rows, layout }) => settled(rows, layout.unordered)
          }),
          merges: O.match(layout, { onNone: A.empty, onSome: (found) => found.merges }),
          hiddenColumns: O.match(layout, { onNone: A.empty, onSome: (found) => found.hiddenColumns })
        },
        warnings: O.match(read, {
          onNone: A.empty<XlsxWarning>,
          onSome: (found) => A.fromIterable(found.reader.warnings)
        })
      }
    })
    const sheets = A.map(readSheetsInOrder, ({ sheet }) => sheet)
    const warnings = A.flatMap(readSheetsInOrder, ({ warnings }) => warnings)
    // Put together as plain data and checked once, whole: a checked `make` for each row, each sheet, the workbook and
    // the read walked every cell again at each level, a third more time on a large file.
    return yield* readOf({ workbook: { dateSystem: opened.dateSystem, sheets, dropped: opened.dropped }, warnings })
  })
)

const issue: {
  (actual: unknown): (error: { readonly message: string }) => SchemaIssue.Issue
  (error: { readonly message: string }, actual: unknown): SchemaIssue.Issue
} = dual(
  2,
  (error: { readonly message: string }, actual: unknown): SchemaIssue.Issue =>
    new SchemaIssue.InvalidValue({ message: error.message }, actual)
)

/** The runtime could not deflate: what `stringify` says, with the way to write the file anyway. */
class NoDeflate extends S.TaggedError<NoDeflate, { readonly brand: unique symbol }>($I.id("NoDeflate"))(
  "NoDeflate",
  {
    message: S.String
  },
  { description: "The runtime could not compress a workbook entry" }
) {}

/**
 * Whether the runtime can deflate, asked once before a deflated write: Effect's zip writer dies when no
 * `deflate-raw` compressor can be made, which no error mapping sees. A stored write needs none.
 */
const deflates = (method: "Deflate" | "Store"): Effect.Effect<void, NoDeflate> =>
  method === "Store"
    ? Effect.void
    : Effect.asVoid(
        Effect.try({
          try: () => new CompressionStream("deflate-raw"),
          catch: () =>
            NoDeflate.make({
              message: "this runtime cannot deflate (no deflate-raw CompressionStream): write with compression Store"
            })
        })
      )

const write: {
  (
    options: WriteOptions
  ): (workbook: Pick<XlsxWorkbook, "dateSystem" | "sheets">) => Effect.Effect<Uint8Array, XlsxStringifyError>
  (
    workbook: Pick<XlsxWorkbook, "dateSystem" | "sheets">,
    options: WriteOptions
  ): Effect.Effect<Uint8Array, XlsxStringifyError>
} = dual(
  2,
  (
    workbook: Pick<XlsxWorkbook, "dateSystem" | "sheets">,
    options: WriteOptions
  ): Effect.Effect<Uint8Array, XlsxStringifyError> =>
    Effect.suspend(() => {
      // What is written is held to the workbook's own schema first (two sheets of one name, a cell past its
      // bounds), then to the number format ids there are, so neither reaches a constructor that throws.
      if (!XlsxWorkbook.Decoded.is({ dateSystem: workbook.dateSystem, sheets: workbook.sheets, dropped: [] })) {
        return Effect.fail(XlsxStringifyError.make({ reason: "the workbook is not one XlsxWorkbook allows" }))
      }
      if (!XlsxWorkbook.formatsFit(workbook)) {
        return Effect.fail(
          XlsxStringifyError.make({
            reason: "the workbook has more custom number formats than the ids 164 to 65,535 can number"
          })
        )
      }
      const method = options.compression
      return deflates(method).pipe(
        Effect.flatMap(() =>
          partsOf(XlsxWorkbook.canonical(workbook)).pipe(
            Effect.fromResult,
            Effect.flatMap((parts) => archiveOf({ parts, method }))
          )
        ),
        Effect.mapError((error) => XlsxStringifyError.make({ reason: error.message }))
      )
    })
)

/** A sheet's rows under the headings of its first row. A heading that is empty or used twice stops the read. */
const toRecords = (sheet: Pick<XlsxWorksheet, "rows" | "info">): Result.Result<ReadonlyArray<XlsxRecord>, string> =>
  O.match(A.head(sheet.rows), {
    onNone: () => Result.succeed([]),
    onSome: (header) => {
      function* entries(): Generator<Result.Result<readonly [number, string], string>> {
        let used = HashSet.empty<string>()
        for (const cell of header.cells) {
          const heading = XlsxValue.recordHeading(cell.value)
          if (O.isNone(heading)) {
            yield Result.fail(`the heading in column ${cell.column + 1} of "${sheet.info.name}" is not text`)
            return
          }
          if (HashSet.has(used, heading.value)) {
            yield Result.fail(`the heading ${heading.value} is used twice`)
            return
          }
          used = HashSet.add(used, heading.value)
          yield Result.succeed([cell.column, heading.value] as const)
        }
      }
      const validated = Result.all(entries())
      if (Result.isFailure(validated)) return Result.fail(validated.failure)
      const headings = HashMap.fromIterable(validated.success)
      const blank = XlsxBlank.make({})
      const defaults = A.getSomes(
        A.map(A.dedupe(A.map(header.cells, (cell) => cell.column)), (column) =>
          headings.pipe(
            HashMap.get(column),
            O.map((heading) => [heading, blank] as const)
          )
        )
      )
      return Result.succeed(
        A.map(A.drop(sheet.rows, 1), (row) =>
          R.fromEntries([
            ...defaults,
            ...A.getSomes(
              A.map(row.cells, (cell) =>
                headings.pipe(
                  HashMap.get(cell.column),
                  O.map((heading) => [heading, cell.value] as const)
                )
              )
            )
          ])
        )
      )
    }
  })

/** The first heading a read cannot give back, with its column number. */
const headingError = (headings: ReadonlyArray<string>): O.Option<string> => {
  for (const [column, heading] of headings.entries()) {
    if (Str.isEmpty(heading)) return O.some(`the heading in column ${column + 1} is empty, which a read refuses`)
    if (!XlsxText.Decoded.is({ kind: "Text", text: heading })) {
      return O.some(`the heading in column ${column + 1} is not text a cell can hold`)
    }
  }
  return O.none()
}

/**
 * Records as one sheet: the headings of the first record in the first row, a date under Excel's short date. What the
 * sheet could not hold, or a read of it could not give back, is refused in words: an empty heading (the read refuses
 * it), records with no heading at all (no row could be written), a heading no cell holds, more headings than columns
 * and more records than rows. A heading of spaces is kept.
 */
const fromRecords: {
  (name: XlsxSheetName): (records: ReadonlyArray<XlsxRecord>) => Result.Result<XlsxWorkbook, string>
  (records: ReadonlyArray<XlsxRecord>, name: XlsxSheetName): Result.Result<XlsxWorkbook, string>
} = dual(2, (records: ReadonlyArray<XlsxRecord>, name: XlsxSheetName): Result.Result<XlsxWorkbook, string> => {
  function* names(): Generator<string> {
    let seen = HashSet.empty<string>()
    for (const record of records) {
      for (const heading of R.keys(record)) {
        if (HashSet.has(seen, heading)) continue
        seen = HashSet.add(seen, heading)
        yield heading
      }
    }
  }
  const headings = A.fromIterable(names())
  if (A.isReadonlyArrayNonEmpty(records) && A.isReadonlyArrayEmpty(headings)) {
    return Result.fail("the records have no heading, so no row of them could be written")
  }
  if (headings.length > MAX_COLUMN + 1) {
    return Result.fail(`the records have ${headings.length} headings, more than a sheet's ${MAX_COLUMN + 1} columns`)
  }
  if (records.length >= MAX_ROW) {
    return Result.fail(`${records.length} records do not fit below a heading row: a sheet has ${MAX_ROW} rows`)
  }
  const invalidHeading = headingError(headings)
  if (O.isSome(invalidHeading)) return Result.fail(invalidHeading.value)
  const header = XlsxRow.make({
    number: 1,
    cells: A.map(headings, (heading, column) => XlsxCell.make({ column, value: XlsxText.make({ text: heading }) }))
  })
  const rows = A.map(records, (record, index) =>
    XlsxRow.make({
      number: index + 2,
      cells: A.filterMap(headings, (heading, column) =>
        R.get(record, heading).pipe(
          O.filter((value) => !XlsxValue.guards.Blank(value)),
          Result.fromOption(constUndefined),
          Result.map((value) => XlsxCell.make({ column, value }))
        )
      )
    })
  )
  return Result.succeed(
    XlsxWorkbook.make({
      sheets: [
        XlsxWorksheet.make({
          info: XlsxSheetInfo.make({ name }),
          rows: A.isReadonlyArrayEmpty(headings) ? [] : [header, ...rows]
        })
      ]
    })
  )
})

/** The read options a reading operation takes: the schema's own, or a codec's read half. */
type AnyReadOptions = XlsxReadOptions | ReadOptions

/** The write options `stringify` takes: the schema's own, or a codec's write half. */
type AnyWriteOptions = XlsxWriteOptions | WriteOptions

/** Which sheet a records codec reads, under the headings of its first row. */
type SheetInput = { readonly sheet: XlsxSheetName; readonly header: "First" }

/**
 * What a file is, from its first bytes and the names inside. Pure, and reads no part.
 *
 * **Example** (Rejecting an empty file before parsing a workbook)
 *
 * ```ts
 * import * as Xlsx from "@beep/xlsx/Xlsx"
 *
 * Xlsx.container(new Uint8Array(0)) // => "NotAnArchive"
 * ```
 *
 * @category getters
 */
export const container = (bytes: Uint8Array): XlsxContainer => sniffContainer(bytes)

/**
 * Reads a workbook: its sheets with their rows, and the oddities read past.
 *
 * @category converting
 */
export const parse: {
  /**
   * Data-first. Reading the date system from the file.
   *
   * **Example** (Reading the date system from the file)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const value = await Effect.runPromise(Xlsx.parse(bytes, XlsxCodecOptions.default.read))
   * value.workbook.dateSystem // => "Date1904"
   * ```
   */
  (bytes: Uint8Array, options: AnyReadOptions): Effect.Effect<XlsxRead, XlsxParseError>
  /**
   * Data-last. Refusing plain text as a workbook.
   *
   * **Example** (Refusing plain text as a workbook)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import * as Result from "effect/Result"
   *
   * const result = await Xlsx.parse(XlsxCodecOptions.default.read)(new TextEncoder().encode("SKU,Qty")).pipe(Effect.result, Effect.runPromise)
   * Result.isFailure(result) // => true
   * ```
   */
  (options: AnyReadOptions): (bytes: Uint8Array) => Effect.Effect<XlsxRead, XlsxParseError>
} = dual(
  2,
  Effect.fn("Xlsx.parse")((bytes: Uint8Array, options: AnyReadOptions) =>
    readWorkbook(bytes, options).pipe(Effect.mapError(XlsxParseError.fromStopped))
  )
)

/**
 * `parse` as a `Result`: reading has no asynchronous step.
 *
 * @category converting
 */
export const parseResult: {
  /**
   * Data-first. Reading the original name of a worksheet.
   *
   * **Example** (Reading the original name of a worksheet)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   * import * as Result from "effect/Result"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const read = Result.getOrThrow(Xlsx.parseResult(bytes, XlsxCodecOptions.default.read))
   * read.workbook.sheets[0].info.name // => "Stock"
   * ```
   */
  (bytes: Uint8Array, options: AnyReadOptions): Result.Result<XlsxRead, XlsxParseError>
  /**
   * Data-last. Detecting invalid workbook bytes synchronously.
   *
   * **Example** (Detecting invalid workbook bytes synchronously)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import * as Result from "effect/Result"
   *
   * const result = Xlsx.parseResult(XlsxCodecOptions.default.read)(new TextEncoder().encode("SKU,Qty"))
   * Result.isFailure(result) // => true
   * ```
   */
  (options: AnyReadOptions): (bytes: Uint8Array) => Result.Result<XlsxRead, XlsxParseError>
} = dual(2, (bytes: Uint8Array, options: AnyReadOptions): Result.Result<XlsxRead, XlsxParseError> =>
  Effect.runSync(readWorkbook(bytes, options).pipe(Effect.mapError(XlsxParseError.fromStopped), Effect.result))
)

/**
 * The workbook without its rows: its date system, and every sheet counted with its merged ranges and hidden columns.
 * One pass over the sheets, none kept.
 *
 * @category getters
 */
export const outline: {
  /**
   * Data-first. Counting the tabs without loading rows.
   *
   * **Example** (Counting the tabs without loading rows)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const value = await Effect.runPromise(Xlsx.outline(bytes, XlsxCodecOptions.default.read))
   * value.sheets.length // => 1
   * ```
   */
  (bytes: Uint8Array, options: AnyReadOptions): Effect.Effect<XlsxOutline, XlsxParseError>
  /**
   * Data-last. Reading the date system from the outline.
   *
   * **Example** (Reading the date system from the outline)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const value = await Effect.runPromise(Xlsx.outline(XlsxCodecOptions.default.read)(bytes))
   * value.dateSystem // => "Date1904"
   * ```
   */
  (options: AnyReadOptions): (bytes: Uint8Array) => Effect.Effect<XlsxOutline, XlsxParseError>
} = dual(
  2,
  Effect.fn("Xlsx.outline")(function* (
    bytes: Uint8Array,
    given: AnyReadOptions
  ): Effect.fn.Return<XlsxOutline, Stopped> {
    const options = yield* Effect.mapError(checkedOptions(given), alone)
    const opened = yield* Effect.mapError(open({ bytes, limits: options.limits }), alone)
    const reads = yield* readSheets({ opened, wanted: opened.sheets, keep: false })
    return XlsxOutline.make({
      dateSystem: opened.dateSystem,
      sheets: A.map(opened.sheets, (entry) => {
        const layout = reads.pipe(
          HashMap.get(entry.path),
          O.flatMap((found) => O.map(found.finished, ({ layout }) => layout))
        )
        const { rows, rowsWithValues, cellsWithValues, lastRow, merges, hiddenColumns } = O.getOrElse(
          layout,
          () => SheetLayout.empty
        )
        return XlsxSheetOutline.make({
          count: XlsxSheetCount.make({
            info: infoOf(entry, layout),
            rows,
            rowsWithValues,
            cellsWithValues,
            lastRow
          }),
          merges,
          hiddenColumns
        })
      })
    })
  }, Effect.mapError(XlsxParseError.fromStopped))
)

/**
 * Every sheet counted, none kept: what a sheet chooser shows and what "the sheet with the most data" is.
 *
 * @category getters
 */
export const sheets: {
  /**
   * Data-first. Counting data rows in an empty tab.
   *
   * **Example** (Counting data rows in an empty tab)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const value = await Effect.runPromise(Xlsx.sheets(bytes, XlsxCodecOptions.default.read))
   * A.map(value, (sheet) => sheet.rowsWithValues) // => [0]
   * ```
   */
  (bytes: Uint8Array, options: AnyReadOptions): Effect.Effect<ReadonlyArray<XlsxSheetCount>, XlsxParseError>
  /**
   * Data-last. Listing names for a sheet chooser.
   *
   * **Example** (Listing names for a sheet chooser)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const value = await Effect.runPromise(Xlsx.sheets(XlsxCodecOptions.default.read)(bytes))
   * A.map(value, (sheet) => sheet.info.name) // => ["Stock"]
   * ```
   */
  (options: AnyReadOptions): (bytes: Uint8Array) => Effect.Effect<ReadonlyArray<XlsxSheetCount>, XlsxParseError>
} = dual(
  2,
  Effect.fn("Xlsx.sheets")((bytes: Uint8Array, options: AnyReadOptions) =>
    Effect.map(outline(bytes, options), (found) => A.map(found.sheets, (sheet) => sheet.count))
  )
)

/**
 * One sheet's rows as they are read, in the order the file wrote them. A sheet the workbook lacks fails with
 * `MissingPart`. The oddities read past are not reported here; `parse` reports them.
 *
 * @category converting
 */
export const rows: {
  /**
   * Data-first. Streaming an empty worksheet.
   *
   * **Example** (Streaming an empty worksheet)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   * import * as Stream from "effect/Stream"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const value = await Xlsx.rows(bytes, "Stock", XlsxCodecOptions.default.read).pipe(Stream.runCollect, Effect.runPromise)
   * value.length // => 0
   * ```
   */
  (bytes: Uint8Array, sheet: string, options: AnyReadOptions): Stream.Stream<XlsxRow, XlsxParseError>
  /**
   * Data-last. Reporting an absent sheet to the stream consumer.
   *
   * **Example** (Reporting an absent sheet to the stream consumer)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   * import * as Stream from "effect/Stream"
   * import * as Result from "effect/Result"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const result = await Xlsx.rows("Missing", XlsxCodecOptions.default.read)(bytes).pipe(Stream.runCollect, Effect.result, Effect.runPromise)
   * Result.isFailure(result) // => true
   * ```
   */
  (sheet: string, options: AnyReadOptions): (bytes: Uint8Array) => Stream.Stream<XlsxRow, XlsxParseError>
} = dual(3, (bytes: Uint8Array, sheet: string, options: AnyReadOptions): Stream.Stream<XlsxRow, XlsxParseError> =>
  checkedOptions(options).pipe(
    Effect.flatMap((checked) => open({ bytes, limits: checked.limits })),
    Effect.map((opened) => {
      const entry = findSheetByName(opened.sheets, sheet, (found) => found.name)
      if (O.isNone(entry)) {
        return Stream.fail(stop(MissingPart.make({ path: Str.slice(0, 1024)(`the sheet ${sheet}`) })))
      }
      const reader = readerOf(entry.value, opened)
      return bodiesOf({ bytes, wanted: (path) => path === entry.value.path }).pipe(
        Stream.take(1),
        Stream.flatMap((part) => eventsOf({ path: part.path, body: part.body, cellChars: opened.limits.maxCellChars })),
        Stream.takeWhile(() => O.isNone(reader.failed)),
        Stream.mapAccum(
          () => reader,
          (state, event) => [state, state.push(event)] as const
        ),
        Stream.map(toRow),
        Stream.concat(Stream.suspend(() => O.match(reader.failed, { onNone: () => Stream.empty, onSome: Stream.fail })))
      )
    }),
    Stream.unwrap,
    Stream.mapError((fatal) => XlsxParseError.fromStopped(alone(fatal))),
    Stream.withSpan("Xlsx.rows")
  )
)

/**
 * One sheet without its rows: its declared extent, merged ranges and hidden columns.
 *
 * @category getters
 */
export const sheetLayout: {
  /**
   * Data-first. Reading a tab name case-insensitively.
   *
   * **Example** (Reading a tab name case-insensitively)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const value = await Effect.runPromise(Xlsx.sheetLayout(bytes, "stock", XlsxCodecOptions.default.read))
   * value.info.name // => "Stock"
   * ```
   */
  (bytes: Uint8Array, sheet: string, options: AnyReadOptions): Effect.Effect<XlsxWorksheet, XlsxParseError>
  /**
   * Data-last. Detecting a missing tab before reading its layout.
   *
   * **Example** (Detecting a missing tab before reading its layout)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   * import * as Result from "effect/Result"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const bytes = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * const result = await Xlsx.sheetLayout("Missing", XlsxCodecOptions.default.read)(bytes).pipe(Effect.result, Effect.runPromise)
   * Result.isFailure(result) // => true
   * ```
   */
  (sheet: string, options: AnyReadOptions): (bytes: Uint8Array) => Effect.Effect<XlsxWorksheet, XlsxParseError>
} = dual(
  3,
  Effect.fn("Xlsx.sheetLayout")(function* (
    bytes: Uint8Array,
    sheet: string,
    given: AnyReadOptions
  ): Effect.fn.Return<XlsxWorksheet, Stopped> {
    const options = yield* Effect.mapError(checkedOptions(given), alone)
    const opened = yield* Effect.mapError(open({ bytes, limits: options.limits }), alone)
    const entry = findSheetByName(opened.sheets, sheet, (found) => found.name)
    if (O.isNone(entry)) {
      return yield* Effect.fail(alone(stop(MissingPart.make({ path: Str.slice(0, 1024)(`the sheet ${sheet}`) }))))
    }
    const reads = yield* readSheets({ opened, wanted: [entry.value], keep: false })
    const layout = reads.pipe(
      HashMap.get(entry.value.path),
      O.flatMap((found) => O.map(found.finished, ({ layout }) => layout))
    )
    return XlsxWorksheet.make({
      info: infoOf(entry.value, layout),
      merges: O.match(layout, { onNone: A.empty, onSome: (found) => found.merges }),
      hiddenColumns: O.match(layout, { onNone: A.empty, onSome: (found) => found.hiddenColumns })
    })
  }, Effect.mapError(XlsxParseError.fromStopped))
)

/**
 * Writes a workbook's values as .xlsx bytes, in its canonical form. An Effect, because deflating uses the runtime's
 * `CompressionStream`.
 *
 * @category converting
 */
export const stringify: {
  /**
   * Data-first. Writing an Excel workbook container.
   *
   * **Example** (Writing an Excel workbook container)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const value = await Effect.runPromise(Xlsx.stringify(book, XlsxCodecOptions.default.write))
   * Xlsx.container(value) // => "Workbook"
   * ```
   */
  (
    workbook: Pick<XlsxWorkbook, "dateSystem" | "sheets">,
    options: AnyWriteOptions
  ): Effect.Effect<Uint8Array, XlsxStringifyError>
  /**
   * Data-last. Preserving the selected date system on disk.
   *
   * **Example** (Preserving the selected date system on disk)
   *
   * ```ts
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
   *
   * const info = XlsxSheetInfo.make({ name: "Stock" })
   * const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info })], dateSystem: "Date1904" })
   * const value = await Effect.runPromise(Xlsx.stringify(XlsxCodecOptions.default.write)(book))
   * const read = await Effect.runPromise(Xlsx.parse(value, XlsxCodecOptions.default.read))
   * read.workbook.dateSystem // => "Date1904"
   * ```
   */
  (
    options: AnyWriteOptions
  ): (workbook: Pick<XlsxWorkbook, "dateSystem" | "sheets">) => Effect.Effect<Uint8Array, XlsxStringifyError>
} = dual(
  2,
  Effect.fn("Xlsx.stringify")((workbook: Pick<XlsxWorkbook, "dateSystem" | "sheets">, options: AnyWriteOptions) =>
    write(workbook, options)
  )
)

/**
 * The whole round trip as one codec: .xlsx bytes on the encoded side, a workbook on the decoded side. Use it with
 * Effect's effectful decoders and encoders. It has nowhere to put warnings, so it drops them; `parse` keeps them.
 *
 * @category constructors
 */
export const fromBytes = (options: CodecOptions): S.Codec<XlsxWorkbook, Uint8Array> =>
  S.Uint8Array.pipe(
    S.decodeTo(
      S.toType(XlsxWorkbook),
      SchemaTransformation.transformEffect({
        decode: (bytes: Uint8Array) =>
          Effect.mapBoth(readWorkbook(bytes, options.read), {
            onSuccess: (read) => read.workbook,
            onFailure: (fatal) => issue(XlsxParseError.fromStopped(fatal), bytes)
          }).pipe(Effect.withSpan("Xlsx.fromBytes.decode")),
        encode: (workbook: XlsxWorkbook) =>
          write(workbook, options.write).pipe(
            Effect.mapError((error) => issue(error, workbook)),
            Effect.withSpan("Xlsx.fromBytes.encode")
          )
      })
    )
  )

/**
 * A workbook encoded as XLSX bytes with the default workbook options.
 *
 * **Details**
 *
 * Uses the default options of {@link fromBytes}.
 *
 * @see {@link XlsxFromBytes.Encoded} for the workbook bytes supplied as a `Uint8Array`
 * @category models
 */
export const XlsxFromBytes = fromBytes(XlsxCodecOptions.default).pipe(
  $I.annotate("XlsxFromBytes", { description: "A workbook encoded as XLSX bytes with the default workbook options." }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type XlsxFromBytes = typeof XlsxFromBytes.Type

export declare namespace XlsxFromBytes {
  /**
   * The workbook file bytes.
   *
   * @see {@link XlsxFromBytes} for the schema that checks the workbook bytes supplied as a `Uint8Array`
   * @category models
   */
  export type Encoded = Uint8Array
}

/**
 * One sheet as records under the headings of its first row, each heading an own property and each value what the
 * cell holds. Writing puts the records on one sheet of that name.
 *
 * @category constructors
 */
export const recordsFromBytes: {
  /**
   * Data-first. Reading quantity under its original heading.
   *
   * **Example** (Reading quantity under its original heading)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxNumber } from "@beep/xlsx/XlsxCell"
   *
   * const input = { sheet: "Stock", header: "First" } as const
   * const codec = Xlsx.bind(Xlsx.recordsFromBytes(input, XlsxCodecOptions.default))
   * const records = [{ Quantity: XlsxNumber.make({ value: 7 }) }]
   * const bytes = await Effect.runPromise(codec.encode(records))
   * const decoded = await Effect.runPromise(codec.decode(bytes))
   * A.map(decoded, (row) => row.Quantity) // => [XlsxNumber.make({ value: 7 })]
   * ```
   */
  (input: SheetInput, options: CodecOptions): S.Codec<ReadonlyArray<XlsxRecord>, Uint8Array>
  /**
   * Data-last. Keeping an item code as text.
   *
   * **Example** (Keeping an item code as text)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxText } from "@beep/xlsx/XlsxCell"
   *
   * const input = { sheet: "Stock", header: "First" } as const
   * const codec = Xlsx.bind(Xlsx.recordsFromBytes(XlsxCodecOptions.default)(input))
   * const records = [{ SKU: XlsxText.make({ text: "007" }) }]
   * const bytes = await Effect.runPromise(codec.encode(records))
   * const decoded = await Effect.runPromise(codec.decode(bytes))
   * A.map(decoded, (row) => row.SKU) // => [XlsxText.make({ text: "007" })]
   * ```
   */
  (options: CodecOptions): (input: SheetInput) => S.Codec<ReadonlyArray<XlsxRecord>, Uint8Array>
} = dual(2, (input: SheetInput, options: CodecOptions): S.Codec<ReadonlyArray<XlsxRecord>, Uint8Array> =>
  S.Uint8Array.pipe(
    S.decodeTo(
      S.Record(S.String, XlsxValue).pipe(S.Array, S.toType),
      SchemaTransformation.transformEffect({
        decode: (bytes: Uint8Array) =>
          readWorkbook(bytes, options.read).pipe(
            Effect.mapError((fatal) => issue(XlsxParseError.fromStopped(fatal), bytes)),
            Effect.flatMap((read) =>
              O.match(XlsxWorkbook.sheet(read.workbook, input.sheet), {
                onNone: () => Effect.fail(issue({ message: `the workbook has no sheet ${input.sheet}` }, bytes)),
                onSome: (sheet) =>
                  toRecords(sheet).pipe(
                    Effect.fromResult,
                    Effect.mapError((message) => issue({ message }, bytes))
                  )
              })
            ),
            Effect.withSpan("Xlsx.recordsFromBytes.decode")
          ),
        encode: (records: ReadonlyArray<XlsxRecord>) =>
          Effect.suspend(() =>
            Result.match(fromRecords(records, input.sheet), {
              onFailure: (message) => Effect.fail(issue({ message }, records)),
              onSuccess: (workbook) => Effect.mapError(write(workbook, options.write), (error) => issue(error, records))
            })
          ).pipe(Effect.withSpan("Xlsx.recordsFromBytes.encode"))
      })
    )
  )
)

/**
 * One sheet's rows decoded through a row schema, under the headings of its first row.
 *
 * @category combinators
 */
export const sheetFromBytes: {
  /**
   * Data-first. Checking a quantity against its row schema.
   *
   * **Example** (Checking a quantity against its row schema)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxNumber } from "@beep/xlsx/XlsxCell"
   * import * as S from "effect/Schema"
   *
   * const input = { sheet: "Stock", header: "First" } as const
   * const row = S.Struct({ Quantity: S.toType(XlsxNumber) })
   * const sheet = Xlsx.sheetFromBytes(row, input, XlsxCodecOptions.default)
   * const codec = Xlsx.bind(sheet)
   * const records = [{ Quantity: XlsxNumber.make({ value: 7 }) }]
   * const bytes = await Effect.runPromise(codec.encode(records))
   * const decoded = await Effect.runPromise(codec.decode(bytes))
   * A.map(decoded, (item) => item.Quantity.value) // => [7]
   * ```
   */
  <A, RD = never, RE = never>(
    row: S.Codec<A, XlsxRecord, RD, RE>,
    choice: SheetInput,
    options: CodecOptions
  ): S.Codec<ReadonlyArray<A>, Uint8Array, RD, RE>
  /**
   * Data-last. Preserving leading zeros in a typed column.
   *
   * **Example** (Preserving leading zeros in a typed column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Xlsx from "@beep/xlsx/Xlsx"
   * import * as Effect from "effect/Effect"
   * import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
   * import { XlsxText } from "@beep/xlsx/XlsxCell"
   * import * as S from "effect/Schema"
   *
   * const input = { sheet: "Stock", header: "First" } as const
   * const row = S.Struct({ SKU: S.toType(XlsxText) })
   * const codec = row.pipe(Xlsx.sheetFromBytes(input, XlsxCodecOptions.default), Xlsx.bind)
   * const records = [{ SKU: XlsxText.make({ text: "007" }) }]
   * const bytes = await Effect.runPromise(codec.encode(records))
   * const decoded = await Effect.runPromise(codec.decode(bytes))
   * A.map(decoded, (item) => item.SKU.text) // => ["007"]
   * ```
   */
  (
    choice: SheetInput,
    options: CodecOptions
  ): <A, RD = never, RE = never>(row: S.Codec<A, XlsxRecord, RD, RE>) => S.Codec<ReadonlyArray<A>, Uint8Array, RD, RE>
} = dual(
  3,
  <A, RD = never, RE = never>(
    row: S.Codec<A, XlsxRecord, RD, RE>,
    choice: SheetInput,
    options: CodecOptions
  ): S.Codec<ReadonlyArray<A>, Uint8Array, RD, RE> => recordsFromBytes(choice, options).pipe(S.decodeTo(S.Array(row)))
)

/**
 * A codec to a target schema with its two directions as functions.
 *
 * @category constructors
 */
export const bind = <T>(schema: S.Codec<T, Uint8Array>): XlsxBoundCodec<T> => ({
  schema,
  decode: S.decodeEffect(schema),
  encode: S.encodeEffect(schema)
})
