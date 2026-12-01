/**
 * The facade of the package: an .xlsx workbook read from bytes into one model with its findings, written back by
 * value, and the whole round trip as one `effect/Schema` codec. The engine is in `internal/` and hands findings
 * back as data; only this file builds the two errors.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableList from "effect/MutableList"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { XlsxBlank, XlsxCell, XlsxText, XlsxValue, recordHeading } from "./XlsxCell.schema.ts"
import type { XlsxContainer, XlsxFatal, XlsxWarning } from "./XlsxDiagnostic.schema.ts"
import { MissingPart } from "./XlsxDiagnostic.schema.ts"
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
import { eventsOf } from "./internal/ooxml.ts"
import type { ReadRow } from "./internal/sheet.ts"
import { SheetReader, emptyLayout, toRow } from "./internal/sheet.ts"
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
      date1904: opened.dateSystem === "1904",
      limits: opened.limits
    })
)

interface SheetRead {
  readonly reader: SheetReader
  readonly rows: MutableList.MutableList<ReadRow>
  readonly layout: MutableRef.MutableRef<O.Option<ReturnType<SheetReader["finish"]>>>
}

/** Reads the XML of the wanted sheets in one pass over the archive, keeping their rows when asked to. */
const readSheets = Effect.fnUntraced(function* (input: {
  readonly opened: Opened
  readonly wanted: ReadonlyArray<SheetEntry>
  readonly keep: boolean
}): Effect.fn.Return<MutableHashMap.MutableHashMap<string, SheetRead>, XlsxFatal> {
  const { opened, keep } = input
  const reads = MutableHashMap.empty<string, SheetRead>()
  for (const entry of input.wanted) {
    if (!MutableHashMap.has(reads, entry.path)) {
      MutableHashMap.set(reads, entry.path, {
        reader: readerOf(entry, opened),
        rows: MutableList.make<ReadRow>(),
        layout: MutableRef.make(O.none())
      })
    }
  }
  yield* bodiesOf({ bytes: opened.bytes, wanted: (path) => MutableHashMap.has(reads, path) }).pipe(
    Stream.mapEffect((part) => {
      const found = MutableHashMap.get(reads, part.path)
      if (O.isNone(found)) return Effect.void
      const read = found.value
      return eventsOf({ path: part.path, body: part.body, cellChars: opened.limits.maxCellChars }).pipe(
        Stream.runForEachArray((events) =>
          Effect.suspend(() => {
            for (const event of events) {
              const rows = read.reader.push(event)
              if (keep) for (const row of rows) MutableList.append(read.rows, row)
            }
            return O.isSome(read.reader.failed) ? Effect.fail(read.reader.failed.value) : Effect.void
          })
        ),
        Effect.map(() => {
          read.layout.current = O.some(read.reader.finish())
        })
      )
    }),
    Stream.runDrain
  )
  return reads
})

const chosen: {
  (options: ReadOptions): (opened: Opened) => ReadonlyArray<SheetEntry>
  (opened: Opened, options: ReadOptions): ReadonlyArray<SheetEntry>
} = dual(2, (opened: Opened, options: ReadOptions): ReadonlyArray<SheetEntry> =>
  XlsxSheetChoice.match(options.sheets, {
    All: () => opened.sheets,
    First: () => A.take(opened.sheets, 1),
    Named: (choice) => {
      const names = MutableHashSet.fromIterable(A.map(choice.names, (name) => S.decodeOption(XlsxSheetNameKey)(name)))
      return A.filter(opened.sheets, (sheet) => MutableHashSet.has(names, S.decodeOption(XlsxSheetNameKey)(sheet.name)))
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

const readWorkbook: {
  (options: ReadOptions): (bytes: Uint8Array) => Effect.Effect<XlsxRead, XlsxFatal>
  (bytes: Uint8Array, options: ReadOptions): Effect.Effect<XlsxRead, XlsxFatal>
} = dual(
  2,
  Effect.fnUntraced(function* (bytes: Uint8Array, options: ReadOptions): Effect.fn.Return<XlsxRead, XlsxFatal> {
    const opened = yield* open({ bytes, limits: options.limits })
    const reads = yield* readSheets({ opened, wanted: chosen(opened, options), keep: true })
    const warnings: Array<XlsxWarning> = []
    const sheets = A.map(opened.sheets, (entry) => {
      const read = MutableHashMap.get(reads, entry.path)
      const layout = O.flatMap(read, (found) => found.layout.current)
      if (O.isSome(read)) for (const warning of read.value.reader.warnings) warnings.push(warning)
      return XlsxWorksheet.make(
        {
          info: infoOf(entry, layout),
          rows: O.match(read, {
            onNone: A.empty,
            onSome: (found) =>
              A.map(
                settled(
                  MutableList.toArray(found.rows),
                  O.exists(found.layout.current, (l) => l.unordered)
                ),
                toRow
              )
          }),
          merges: O.match(layout, { onNone: A.empty, onSome: (found) => found.merges }),
          hiddenColumns: O.match(layout, { onNone: A.empty, onSome: (found) => found.hiddenColumns })
        },
        { disableChecks: true }
      )
    })
    return XlsxRead.make(
      {
        workbook: XlsxWorkbook.make(
          {
            dateSystem: opened.dateSystem,
            sheets,
            dropped: opened.dropped
          },
          { disableChecks: true }
        ),
        warnings
      },
      { disableChecks: true }
    )
  })
)

const parseError = (fatal: XlsxFatal): XlsxParseError => XlsxParseError.make({ fatal })

const issue: {
  (actual: unknown): (error: { readonly message: string }) => SchemaIssue.Issue
  (error: { readonly message: string }, actual: unknown): SchemaIssue.Issue
} = dual(
  2,
  (error: { readonly message: string }, actual: unknown): SchemaIssue.Issue =>
    new SchemaIssue.InvalidValue({ message: error.message }, actual)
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
    Effect.mapError(
      Effect.suspend(() =>
        Effect.flatMap(Effect.fromResult(partsOf(XlsxWorkbook.canonical(workbook))), (parts) =>
          archiveOf({ parts, method: options.compression === "store" ? "Store" : "Deflate" })
        )
      ),
      (error) => XlsxStringifyError.make({ reason: error.message })
    )
)

/** A sheet's rows under the headings of its first row. A heading that is empty or used twice stops the read. */
const toRecords = (sheet: Pick<XlsxWorksheet, "rows" | "info">): Result.Result<ReadonlyArray<XlsxRecord>, string> =>
  O.match(A.head(sheet.rows), {
    onNone: () => Result.succeed([]),
    onSome: (header) => {
      const headings = MutableHashMap.empty<number, string>()
      const used = MutableHashSet.empty<string>()
      for (const cell of header.cells) {
        const heading = recordHeading(cell.value)
        if (O.isNone(heading))
          return Result.fail(`the heading in column ${cell.column + 1} of "${sheet.info.name}" is not text`)
        if (MutableHashSet.has(used, heading.value)) return Result.fail(`the heading ${heading.value} is used twice`)
        MutableHashSet.add(used, heading.value)
        MutableHashMap.set(headings, cell.column, heading.value)
      }
      const blank = XlsxBlank.make({})
      return Result.succeed(
        A.map(A.drop(sheet.rows, 1), (row) => {
          const entries: Array<readonly [string, XlsxValue]> = []
          for (const [, heading] of headings) entries.push([heading, blank])
          for (const cell of row.cells) {
            const heading = MutableHashMap.get(headings, cell.column)
            if (O.isSome(heading)) entries.push([heading.value, cell.value])
          }
          return R.fromEntries(entries)
        })
      )
    }
  })

/** Records as one sheet: the headings of the first record in the first row, a date under Excel's short date. */
const fromRecords: {
  (name: XlsxSheetName): (records: ReadonlyArray<XlsxRecord>) => XlsxWorkbook
  (records: ReadonlyArray<XlsxRecord>, name: XlsxSheetName): XlsxWorkbook
} = dual(2, (records: ReadonlyArray<XlsxRecord>, name: XlsxSheetName): XlsxWorkbook => {
  const headings: Array<string> = []
  const seen = MutableHashSet.empty<string>()
  for (const record of records) {
    for (const heading of R.keys(record)) {
      if (MutableHashSet.has(seen, heading)) continue
      MutableHashSet.add(seen, heading)
      headings.push(heading)
    }
  }
  const header = XlsxRow.make({
    number: 1,
    cells: A.map(headings, (heading, column) => XlsxCell.make({ column, value: XlsxText.make({ text: heading }) }))
  })
  const rows = A.map(records, (record, index) =>
    XlsxRow.make({
      number: index + 2,
      cells: A.getSomes(
        A.map(headings, (heading, column) =>
          O.map(
            O.filter(R.get(record, heading), (value) => value.kind !== "Blank"),
            (value) => XlsxCell.make({ column, value })
          )
        )
      )
    })
  )
  return XlsxWorkbook.make({
    sheets: [
      XlsxWorksheet.make({
        info: XlsxSheetInfo.make({ name }),
        rows: A.isReadonlyArrayEmpty(headings) ? [] : [header, ...rows]
      })
    ]
  })
})

/** The read options a reading operation takes: the schema's own, or a codec's read half. */
type AnyReadOptions = XlsxReadOptions | ReadOptions

/** The write options `stringify` takes: the schema's own, or a codec's write half. */
type AnyWriteOptions = XlsxWriteOptions | WriteOptions

/** Which sheet a records codec reads, under the headings of its first row. */
type SheetInput = { readonly sheet: XlsxSheetName; readonly header: "first" }

/**
 * What a file is, from its first bytes and the names inside. Pure, and reads no part.
 *
 * **Example** (Read a workbook and list its sheets)
 *
 * ```ts
 * import * as Xlsx from "@beep/xlsx/Xlsx"
 * import { XlsxReadOptions } from "@beep/xlsx/XlsxOptions"
 * import * as Effect from "effect/Effect"
 *
 * const program = Effect.gen(function* () {
 *   const bytes = new Uint8Array(0) // the bytes of an .xlsx file
 *   const read = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
 *   return read.workbook.sheets.length
 * })
 * ```
 *
 * @category codecs
 */
export const container = (bytes: Uint8Array): XlsxContainer => sniffContainer(bytes)

/**
 * Reads a workbook: its sheets with their rows, and the oddities read past.
 *
 * @category codecs
 */
export const parse: {
  (bytes: Uint8Array, options: AnyReadOptions): Effect.Effect<XlsxRead, XlsxParseError>
  (options: AnyReadOptions): (bytes: Uint8Array) => Effect.Effect<XlsxRead, XlsxParseError>
} = dual(
  2,
  Effect.fn("Xlsx.parse")((bytes: Uint8Array, options: AnyReadOptions) =>
    readWorkbook(bytes, options).pipe(Effect.mapError(parseError))
  )
)

/**
 * `parse` as a `Result`: reading has no asynchronous step.
 *
 * @category codecs
 */
export const parseResult: {
  (bytes: Uint8Array, options: AnyReadOptions): Result.Result<XlsxRead, XlsxParseError>
  (options: AnyReadOptions): (bytes: Uint8Array) => Result.Result<XlsxRead, XlsxParseError>
} = dual(2, (bytes: Uint8Array, options: AnyReadOptions): Result.Result<XlsxRead, XlsxParseError> =>
  Effect.runSync(readWorkbook(bytes, options).pipe(Effect.mapError(parseError), Effect.result))
)

/**
 * The workbook without its rows: its date system, and every sheet counted with its merged ranges and hidden columns.
 * One pass over the sheets, none kept.
 *
 * @category codecs
 */
export const outline: {
  (bytes: Uint8Array, options: AnyReadOptions): Effect.Effect<XlsxOutline, XlsxParseError>
  (options: AnyReadOptions): (bytes: Uint8Array) => Effect.Effect<XlsxOutline, XlsxParseError>
} = dual(
  2,
  Effect.fn("Xlsx.outline")(function* (
    bytes: Uint8Array,
    options: AnyReadOptions
  ): Effect.fn.Return<XlsxOutline, XlsxFatal> {
    const opened = yield* open({ bytes, limits: options.limits })
    const reads = yield* readSheets({ opened, wanted: opened.sheets, keep: false })
    return XlsxOutline.make({
      dateSystem: opened.dateSystem,
      sheets: A.map(opened.sheets, (entry) => {
        const layout = O.flatMap(MutableHashMap.get(reads, entry.path), (found) => found.layout.current)
        const { rows, rowsWithValues, cellsWithValues, lastRow, merges, hiddenColumns } = O.getOrElse(
          layout,
          () => emptyLayout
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
  }, Effect.mapError(parseError))
)

/**
 * Every sheet counted, none kept: what a sheet chooser shows and what "the sheet with the most data" is.
 *
 * @category codecs
 */
export const sheets: {
  (bytes: Uint8Array, options: AnyReadOptions): Effect.Effect<ReadonlyArray<XlsxSheetCount>, XlsxParseError>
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
 * @category codecs
 */
export const rows: {
  (bytes: Uint8Array, sheet: string, options: AnyReadOptions): Stream.Stream<XlsxRow, XlsxParseError>
  (sheet: string, options: AnyReadOptions): (bytes: Uint8Array) => Stream.Stream<XlsxRow, XlsxParseError>
} = dual(3, (bytes: Uint8Array, sheet: string, options: AnyReadOptions): Stream.Stream<XlsxRow, XlsxParseError> =>
  Stream.unwrap(
    Effect.map(open({ bytes, limits: options.limits }), (opened) => {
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
    })
  ).pipe(Stream.mapError(parseError), Stream.withSpan("Xlsx.rows"))
)

/**
 * One sheet without its rows: its declared extent, merged ranges and hidden columns.
 *
 * @category codecs
 */
export const sheetLayout: {
  (bytes: Uint8Array, sheet: string, options: AnyReadOptions): Effect.Effect<XlsxWorksheet, XlsxParseError>
  (sheet: string, options: AnyReadOptions): (bytes: Uint8Array) => Effect.Effect<XlsxWorksheet, XlsxParseError>
} = dual(
  3,
  Effect.fn("Xlsx.sheetLayout")(function* (
    bytes: Uint8Array,
    sheet: string,
    options: AnyReadOptions
  ): Effect.fn.Return<XlsxWorksheet, XlsxFatal> {
    const opened = yield* open({ bytes, limits: options.limits })
    const entry = findSheetByName(opened.sheets, sheet, (found) => found.name)
    if (O.isNone(entry)) {
      return yield* Effect.fail(stop(MissingPart.make({ path: Str.slice(0, 1024)(`the sheet ${sheet}`) })))
    }
    const reads = yield* readSheets({ opened, wanted: [entry.value], keep: false })
    const layout = O.flatMap(MutableHashMap.get(reads, entry.value.path), (found) => found.layout.current)
    return XlsxWorksheet.make({
      info: infoOf(entry.value, layout),
      merges: O.match(layout, { onNone: A.empty, onSome: (found) => found.merges }),
      hiddenColumns: O.match(layout, { onNone: A.empty, onSome: (found) => found.hiddenColumns })
    })
  }, Effect.mapError(parseError))
)

/**
 * Writes a workbook's values as .xlsx bytes, in its canonical form. An Effect, because deflating uses the runtime's
 * `CompressionStream`.
 *
 * @category codecs
 */
export const stringify: {
  (
    workbook: Pick<XlsxWorkbook, "dateSystem" | "sheets">,
    options: AnyWriteOptions
  ): Effect.Effect<Uint8Array, XlsxStringifyError>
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
 * @category codecs
 */
export const fromBytes = (options: CodecOptions): S.Codec<XlsxWorkbook, Uint8Array> =>
  S.Uint8Array.pipe(
    S.decodeTo(
      S.toType(XlsxWorkbook),
      SchemaTransformation.transformEffect({
        decode: (bytes: Uint8Array) =>
          Effect.mapBoth(readWorkbook(bytes, options.read), {
            onSuccess: (read) => read.workbook,
            onFailure: (fatal) => issue(parseError(fatal), bytes)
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
 * `fromBytes` with the starting options.
 *
 * @category codecs
 */
export const XlsxFromBytes: S.Codec<XlsxWorkbook, Uint8Array> = fromBytes(XlsxCodecOptions.default)

/**
 * One sheet as records under the headings of its first row, each heading an own property and each value what the
 * cell holds. Writing puts the records on one sheet of that name.
 *
 * @category codecs
 */
export const recordsFromBytes: {
  (input: SheetInput, options: CodecOptions): S.Codec<ReadonlyArray<XlsxRecord>, Uint8Array>
  (options: CodecOptions): (input: SheetInput) => S.Codec<ReadonlyArray<XlsxRecord>, Uint8Array>
} = dual(2, (input: SheetInput, options: CodecOptions): S.Codec<ReadonlyArray<XlsxRecord>, Uint8Array> =>
  S.Uint8Array.pipe(
    S.decodeTo(
      S.Record(S.String, XlsxValue).pipe(S.Array, S.toType),
      SchemaTransformation.transformEffect({
        decode: (bytes: Uint8Array) =>
          Effect.flatMap(
            Effect.mapError(readWorkbook(bytes, options.read), (fatal) => issue(parseError(fatal), bytes)),
            (read) =>
              O.match(XlsxWorkbook.sheet(read.workbook, input.sheet), {
                onNone: () => Effect.fail(issue({ message: `the workbook has no sheet ${input.sheet}` }, bytes)),
                onSome: (sheet) =>
                  Effect.mapError(Effect.fromResult(toRecords(sheet)), (message) => issue({ message }, bytes))
              })
          ).pipe(Effect.withSpan("Xlsx.recordsFromBytes.decode")),
        encode: (records: ReadonlyArray<XlsxRecord>) =>
          Effect.suspend(() => write(fromRecords(records, input.sheet), options.write)).pipe(
            Effect.mapError((error) => issue(error, records)),
            Effect.withSpan("Xlsx.recordsFromBytes.encode")
          )
      })
    )
  )
)

/**
 * One sheet's rows decoded through a row schema, under the headings of its first row.
 *
 * @category codecs
 */
export const sheetFromBytes: {
  <A, RD = never, RE = never>(
    row: S.Codec<A, XlsxRecord, RD, RE>,
    choice: SheetInput,
    options: CodecOptions
  ): S.Codec<ReadonlyArray<A>, Uint8Array, RD, RE>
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
 * @category codecs
 */
export const bind = <T>(schema: S.Codec<T, Uint8Array>): XlsxBoundCodec<T> => ({
  schema,
  decode: S.decodeEffect(schema),
  encode: S.encodeEffect(schema)
})
