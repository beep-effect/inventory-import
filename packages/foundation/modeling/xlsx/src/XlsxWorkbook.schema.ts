/**
 * A workbook as this package holds it: its date system, its sheets with their rows of cells, merged ranges and
 * hidden rows and columns, and the names of the parts it saw and does not model.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { MAX_COLUMN, MAX_ROW, XlsxAddress, XlsxColumn, XlsxRange, XlsxRowNumber } from "./XlsxAddress.schema.ts"
import { XlsxCell, XlsxNumberFormat, XlsxValue } from "./XlsxCell.schema.ts"
import { XlsxDateSystem } from "./XlsxSerial.schema.ts"
import { $I } from "./internal/identity.ts"
import { builtinFormats } from "./internal/numberFormat.ts"
import { isXmlSafe } from "./internal/text.ts"

/**
 * Whether a sheet is shown, hidden, or hidden from the menus too
 *
 * **Details**
 *
 * Whether a sheet is shown, hidden, or hidden so that only a macro can show it.
 *
 * @see {@link XlsxSheetState.Encoded} for the input alternatives including `"visible"` and `"hidden"`
 * @category models
 */
// literal-case: SpreadsheetML ST_SheetState, read from and written to the sheet's state attribute as written
export const XlsxSheetState = LiteralKit(["visible", "hidden", "veryHidden"]).pipe(
  $I.annotate("XlsxSheetState", { description: "Whether a sheet is shown, hidden, or hidden from the menus too" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type XlsxSheetState = typeof XlsxSheetState.Type

export declare namespace XlsxSheetState {
  /**
   * The worksheet visibility label stored on the workbook’s sheet entry.
   *
   * @see {@link XlsxSheetState} for the schema that distinguishes the cases including `"visible"` and `"hidden"`
   * @category models
   */
  // literal-case: SpreadsheetML ST_SheetState (the sheet's state attribute)
  export type Encoded = "visible" | "hidden" | "veryHidden"
}

const uniqueBy: {
  (expected: string): <T>(key: (value: T) => unknown) => SchemaAST.Filter<ReadonlyArray<T>>
  <T>(key: (value: T) => unknown, expected: string): SchemaAST.Filter<ReadonlyArray<T>>
} = dual(2, <T>(key: (value: T) => unknown, expected: string): SchemaAST.Filter<ReadonlyArray<T>> =>
  S.makeFilter<ReadonlyArray<T>>(
    (values) => {
      const seen = MutableHashSet.empty<unknown>()
      for (const value of values) {
        const comparison = key(value)
        if (MutableHashSet.has(seen, comparison)) return false
        MutableHashSet.add(seen, comparison)
      }
      return true
    },
    {
      title: "Unique keys",
      description: "Each value has a distinct comparison key",
      expected,
      arbitraryConstraint: { uniqueBy: key }
    }
  )
)

/**
 * One row of a sheet
 *
 * **Details**
 *
 * One row of a sheet: its number, whether it is hidden, and the cells that hold something, no column twice. The
 * reader hands the cells in rising column order.
 *
 * @see {@link XlsxRow.Encoded} for fields such as `number` and `hidden`
 * @category models
 */
export class XlsxRow extends S.Opaque<XlsxRow, { readonly brand: unique symbol }>()(
  S.Struct({
    number: XlsxRowNumber.pipe(S.annotateKey({ description: "The row's number, from 1" })),
    hidden: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the row is hidden" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    cells: S.Array(XlsxCell.annotateKey({ description: "One cell" }))
      .check(
        S.isMaxLength(MAX_COLUMN + 1),
        uniqueBy((cell: { readonly column: number }) => cell.column, "cells with no column twice")
      )
      .pipe(S.annotateKey({ description: "The row's cells, no column twice" }))
  }).pipe($I.annotate("XlsxRow", { description: "One row of a sheet" }))
) {
  /** Whether no cell of the row holds a value a person would count as data. */
  static readonly isBlank = (row: Pick<XlsxRow, "cells">): boolean =>
    A.every(row.cells, (cell) => !XlsxValue.holdsSomething(cell.value))

  /** The cell at a column, when the row has one there. */
  static readonly cellAt: {
    /**
     * Data-first. Finding a cell by its column in a sparse row.
     *
     * **Example** (Finding a cell by its column in a sparse row)
     *
     * ```ts
     * import { XlsxRow } from "@beep/xlsx/XlsxWorkbook"
     * import { XlsxCell } from "@beep/xlsx/XlsxCell"
     * import * as O from "effect/Option"
     *
     * const row = { cells: [XlsxCell.blank(2)] }
     * O.getOrThrow(XlsxRow.cellAt(row, 2)).column // => 2
     * ```
     */
    (row: Pick<XlsxRow, "cells">, column: XlsxColumn): O.Option<XlsxRow["cells"][number]>
    /**
     * Data-last. Distinguishing an absent cell from a blank cell.
     *
     * **Example** (Distinguishing an absent cell from a blank cell)
     *
     * ```ts
     * import { XlsxRow } from "@beep/xlsx/XlsxWorkbook"
     * import { XlsxCell } from "@beep/xlsx/XlsxCell"
     * import * as O from "effect/Option"
     *
     * const row = { cells: [XlsxCell.blank(2)] }
     * O.isNone(XlsxRow.cellAt(0)(row)) // => true
     * ```
     */
    (column: XlsxColumn): (row: Pick<XlsxRow, "cells">) => O.Option<XlsxRow["cells"][number]>
  } = dual(2, (row: Pick<XlsxRow, "cells">, column: XlsxColumn): O.Option<XlsxRow["cells"][number]> =>
    A.findFirst(row.cells, (cell) => cell.column === column)
  )
}

export declare namespace XlsxRow {
  /**
   * `XlsxRow` on the wire.
   *
   * @see {@link XlsxRow} for the schema that checks fields such as `number` and `hidden`
   * @category models
   */
  export interface Encoded {
    readonly number: XlsxRowNumber.Encoded
    readonly hidden?: boolean
    readonly cells: ReadonlyArray<XlsxCell.Encoded>
  }
}

/**
 * A sheet's name
 *
 * **Details**
 *
 * A sheet's name. Excel allows 1 to 31 characters and none of `: \ / ? * [ ]`; other programs write longer names and
 * a file's sheet is still read, so the schema asks only for a name XML can carry. {@link fitsExcel} says whether Excel
 * would take it.
 *
 * @see {@link XlsxSheetName.Encoded} for the xlsx sheet name supplied as a string
 * @category models
 */
export const XlsxSheetName = S.String.check(
  S.isMinLength(1),
  S.isMaxLength(255),
  S.makeFilter(isXmlSafe, {
    title: "XML-safe sheet name",
    description: "A sheet name that can be represented in workbook XML",
    expected: "a name without control characters"
  })
).pipe(
  $I.annotate("XlsxSheetName", { description: "A sheet's name" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * A sheet name used only for case-insensitive comparison
 *
 * **Details**
 *
 * Case-insensitive sheet comparison key. Decode both names; the workbook keeps its original spelling.
 *
 * The decoded comparison key.
 *
 * @see {@link XlsxSheetNameKey.Encoded} for the sheet name with its original spelling
 * @see {@link XlsxWorkbook} for how a workbook enforces unique names while preserving their spelling
 * @category models
 */
export const XlsxSheetNameKey = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("XlsxSheetNameKey", { description: "A sheet name used only for case-insensitive comparison" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type XlsxSheetNameKey = typeof XlsxSheetNameKey.Type

export declare namespace XlsxSheetNameKey {
  /**
   * `XlsxSheetNameKey` on the wire.
   *
   * @see {@link XlsxSheetNameKey} for the codec that lowercases the original sheet name
   * @category models
   */
  export type Encoded = string
}

/** Finds the first sheet with the requested name, ignoring case.
 *
 * @category getters
 */
export const findSheetByName: {
  /**
   * Data-last. Reading tab names from application records.
   *
   * **Example** (Reading tab names from application records)
   *
   * ```ts
   * import { findSheetByName } from "@beep/xlsx/XlsxWorkbook"
   * import * as O from "effect/Option"
   *
   * const lookup = findSheetByName("stock", (s: { title: string }) => s.title)
   * O.getOrThrow(lookup([{ title: "Stock" }])).title // => "Stock"
   * ```
   */
  <T>(name: string, nameOf: (sheet: T) => string): (sheets: ReadonlyArray<T>) => O.Option<T>
  /**
   * Data-first. Finding an entry by its displayed tab name.
   *
   * **Example** (Finding an entry by its displayed tab name)
   *
   * ```ts
   * import { findSheetByName } from "@beep/xlsx/XlsxWorkbook"
   * import * as O from "effect/Option"
   *
   * const sheets = ["Invoices", "Orders"]
   * O.getOrThrow(findSheetByName(sheets, "orders", (s) => s)) // => "Orders"
   * ```
   */
  <T>(sheets: ReadonlyArray<T>, name: string, nameOf: (sheet: T) => string): O.Option<T>
} = dual(3, <T>(sheets: ReadonlyArray<T>, name: string, nameOf: (sheet: T) => string): O.Option<T> => {
  const comparison = XlsxSheetNameKey.decodeOption(name)
  return A.findFirst(sheets, (sheet) => Eq.equals(XlsxSheetNameKey.decodeOption(nameOf(sheet)), comparison))
})

/**
 * A sheet name Excel itself would take
 *
 * **Details**
 *
 * A sheet name Excel itself would take: a {@link XlsxSheetName} of at most 31 characters and none of `: \ / ? * [ ]`.
 *
 * @see {@link XlsxExcelSheetName.Encoded} for the xlsx excel sheet name supplied as a string
 * @category models
 */
export const XlsxExcelSheetName = XlsxSheetName.check(
  S.isMaxLength(31),
  S.isPattern(/^[^:\\/?*[\]]*$/, {
    expected: "a name without any of : \\ / ? * [ ]"
  })
).pipe(
  $I.annotate("XlsxExcelSheetName", { description: "A sheet name Excel itself would take" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type XlsxExcelSheetName = typeof XlsxExcelSheetName.Type

export declare namespace XlsxExcelSheetName {
  /**
   * `XlsxExcelSheetName` on the wire.
   *
   * @see {@link XlsxExcelSheetName} for the schema that checks the xlsx excel sheet name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whether Excel itself would accept a sheet name: at most 31 characters and none of `: \ / ? * [ ]`.
 *
 * @category predicates
 */
export const fitsExcel: (name: XlsxSheetName) => boolean = XlsxExcelSheetName.is

export type XlsxSheetName = typeof XlsxSheetName.Type

export declare namespace XlsxSheetName {
  /**
   * `XlsxSheetName` on the wire.
   *
   * @see {@link XlsxSheetName} for the schema that checks the xlsx sheet name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A sheet's name, state and declared extent
 *
 * **Details**
 *
 * What the workbook part alone says of a sheet. `declared` is the extent the file claims for it, kept as a claim and
 * never used to decide where the data ends.
 *
 * @see {@link XlsxSheetInfo.Encoded} for fields such as `name` and `state`
 * @category models
 */
export class XlsxSheetInfo extends S.Opaque<XlsxSheetInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    name: XlsxSheetName.pipe(S.annotateKey({ description: "The sheet's name" })),
    state: XlsxSheetState.pipe(
      S.annotateKey({ description: "Whether the sheet is shown" }),
      S.withConstructorDefault(Effect.succeed("visible" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("visible" as const))
    ),
    declared: S.Option(XlsxRange).pipe(
      S.annotateKey({ description: "The extent the file claims for the sheet, when it claims one" }),
      S.withConstructorDefault(Effect.succeedNone),
      S.withDecodingDefaultTypeKey(Effect.succeedNone)
    )
  }).pipe($I.annotate("XlsxSheetInfo", { description: "A sheet's name, state and declared extent" }))
) {}

export declare namespace XlsxSheetInfo {
  /**
   * `XlsxSheetInfo` on the wire.
   *
   * @see {@link XlsxSheetInfo} for the schema that checks fields such as `name` and `state`
   * @category models
   */
  export interface Encoded {
    readonly name: XlsxSheetName.Encoded
    readonly state?: XlsxSheetState.Encoded
    readonly declared?: O.Option<XlsxRange.Encoded>
  }
}

const count: {
  (description: string): (maximum: number) => S.Int
  (maximum: number, description: string): S.Int
} = dual(2, (maximum: number, description: string): S.Int =>
  S.Int.check(S.isBetween({ minimum: 0, maximum })).pipe(S.annotateKey({ description }))
)

/**
 * How much a sheet holds
 *
 * **Details**
 *
 * What one pass over a sheet learns without keeping it: how many rows it writes, how many of them and how many
 * cells hold something, and its last such row.
 *
 * @see {@link XlsxSheetCount.Encoded} for fields such as `info` and `rows`
 * @category models
 */
export class XlsxSheetCount extends S.Opaque<XlsxSheetCount, { readonly brand: unique symbol }>()(
  S.Struct({
    info: XlsxSheetInfo.pipe(S.annotateKey({ description: "The sheet" })),
    rows: count(MAX_ROW, "Rows the sheet writes, empty ones included"),
    rowsWithValues: count(MAX_ROW, "Rows with at least one cell that holds something"),
    cellsWithValues: count(MAX_ROW * (MAX_COLUMN + 1), "Cells that hold something"),
    lastRow: S.Option(XlsxRowNumber).pipe(
      S.annotateKey({ description: "The last row with a cell that holds something, when there is one" })
    )
  }).pipe($I.annotate("XlsxSheetCount", { description: "How much a sheet holds" }))
) {}

export declare namespace XlsxSheetCount {
  /**
   * `XlsxSheetCount` on the wire.
   *
   * @see {@link XlsxSheetCount} for the schema that checks fields such as `info` and `rows`
   * @category models
   */
  export interface Encoded {
    readonly info: XlsxSheetInfo.Encoded
    readonly rows: number
    readonly rowsWithValues: number
    readonly cellsWithValues: number
    readonly lastRow: O.Option<XlsxRowNumber.Encoded>
  }
}

/**
 * The first id a workbook's own number formats take; lower ids are Excel's.
 *
 * @category constants
 */
export const FIRST_CUSTOM_FORMAT = 164

/**
 * Every date of a workbook has a calendar day in its date system: counted from 1904, the last day of 9999 is 1,462
 * days earlier than counted from 1900 (`XlsxDateSystem.maxSerial`), and a later serial is a number no read gives back as a date.
 */
const datesFitSystem = S.makeFilter<{
  readonly dateSystem: XlsxDateSystem
  readonly sheets: ReadonlyArray<{
    readonly rows: ReadonlyArray<{ readonly cells: ReadonlyArray<{ readonly value: XlsxValue }> }>
  }>
}>(
  (workbook) => {
    const last = XlsxDateSystem.maxSerial(workbook.dateSystem)
    return A.every(workbook.sheets, (sheet) =>
      A.every(sheet.rows, (row) =>
        A.every(row.cells, (cell) => !(XlsxValue.guards.Date(cell.value) && cell.value.serial > last))
      )
    )
  },
  {
    title: "Dates its date system shows",
    description: "Every date of the workbook is on or before the last day its date system has a calendar for",
    expected: "dates on or before 31 December 9999 in the workbook's date system"
  }
)

/** The last number format id a workbook can hold. */
const LAST_FORMAT_ID = 65_535

/** Excel's own id for each built-in code, the lowest where a code has two. */
const builtinIds: R.ReadonlyRecord<string, number> = R.fromIterableWith(
  A.reverse(R.toEntries(builtinFormats)),
  ([id, code]) => [code, Number(id)]
)

const byRowNumber = Order.mapInput(Order.Number, (row: { readonly number: number }) => row.number)
const byColumn = Order.mapInput(Order.Number, (cell: { readonly column: number }) => cell.column)

const isWritten = (cell: Pick<XlsxCell, "value" | "formula">): boolean =>
  !XlsxValue.guards.Blank(cell.value) || O.isSome(cell.formula)

const boundsOf: {
  (includes: (cell: XlsxRow["cells"][number]) => boolean): (sheet: Pick<XlsxWorksheet, "rows">) => O.Option<XlsxRange>
  (sheet: Pick<XlsxWorksheet, "rows">, includes: (cell: XlsxRow["cells"][number]) => boolean): O.Option<XlsxRange>
} = dual(
  2,
  (sheet: Pick<XlsxWorksheet, "rows">, includes: (cell: XlsxRow["cells"][number]) => boolean): O.Option<XlsxRange> => {
    const { firstRow, lastRow, firstColumn, lastColumn } = A.reduce(
      sheet.rows,
      { firstRow: MAX_ROW + 1, lastRow: 0, firstColumn: MAX_COLUMN + 1, lastColumn: -1 },
      (bounds, row) =>
        A.reduce(row.cells, bounds, (bounds, cell) =>
          includes(cell)
            ? {
                firstRow: Math.min(bounds.firstRow, row.number),
                lastRow: Math.max(bounds.lastRow, row.number),
                firstColumn: Math.min(bounds.firstColumn, cell.column),
                lastColumn: Math.max(bounds.lastColumn, cell.column)
              }
            : bounds
        )
    )
    return lastRow === 0
      ? O.none()
      : O.some(
          XlsxRange.make({
            first: XlsxAddress.make({ column: firstColumn, row: firstRow }),
            last: XlsxAddress.make({ column: lastColumn, row: lastRow })
          })
        )
  }
)

/**
 * One sheet of a workbook
 *
 * **Details**
 *
 * One sheet with its rows. No row number is used twice; the reader hands rows in rising order.
 *
 * @see {@link XlsxWorksheet.Encoded} for fields such as `info` and `rows`
 * @category models
 */
export class XlsxWorksheet extends S.Opaque<XlsxWorksheet, { readonly brand: unique symbol }>()(
  S.Struct({
    info: XlsxSheetInfo.pipe(S.annotateKey({ description: "The sheet's name, state and declared extent" })),
    rows: S.Array(XlsxRow.annotateKey({ description: "One row" }))
      .check(uniqueBy((row: { readonly number: number }) => row.number, "rows with no number twice"))
      .pipe(
        S.annotateKey({ description: "The rows the sheet writes, no number twice" }),
        S.withConstructorDefault(Effect.succeed([])),
        S.withDecodingDefaultTypeKey(Effect.succeed([]))
      ),
    merges: S.Array(XlsxRange.annotateKey({ description: "One merged range" })).pipe(
      S.annotateKey({ description: "The merged ranges" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    hiddenColumns: S.Array(XlsxColumn.annotateKey({ description: "One hidden column" }))
      .check(S.isUnique())
      .pipe(
        S.annotateKey({ description: "The hidden columns" }),
        S.withConstructorDefault(Effect.succeed([])),
        S.withDecodingDefaultTypeKey(Effect.succeed([]))
      )
  }).pipe($I.annotate("XlsxWorksheet", { description: "One sheet of a workbook" }))
) {
  /** The smallest range that holds every cell with something in it, when the sheet has one. */
  static readonly extent = (sheet: Pick<XlsxWorksheet, "rows">): O.Option<XlsxRange> =>
    boundsOf(sheet, (cell) => XlsxValue.holdsSomething(cell.value))

  /** How much a sheet holds, counted from its rows. */
  static readonly count = (sheet: Pick<XlsxWorksheet, "info" | "rows">): XlsxSheetCount => {
    const { rowsWithValues, cellsWithValues, lastRow } = A.reduce(
      sheet.rows,
      { rowsWithValues: 0, cellsWithValues: 0, lastRow: 0 },
      (count, row) => {
        const held = A.countBy(row.cells, (cell) => XlsxValue.holdsSomething(cell.value))
        return held === 0
          ? count
          : {
              rowsWithValues: count.rowsWithValues + 1,
              cellsWithValues: count.cellsWithValues + held,
              lastRow: Math.max(count.lastRow, row.number)
            }
      }
    )
    return XlsxSheetCount.make({
      info: sheet.info,
      rows: sheet.rows.length,
      rowsWithValues,
      cellsWithValues,
      lastRow: lastRow === 0 ? O.none() : O.some(lastRow)
    })
  }

  /** The smallest range that holds every cell the sheet writes, formulas without a result included. */
  static readonly written = (sheet: Pick<XlsxWorksheet, "rows">): O.Option<XlsxRange> => boundsOf(sheet, isWritten)
}

export declare namespace XlsxWorksheet {
  /**
   * `XlsxWorksheet` on the wire.
   *
   * @see {@link XlsxWorksheet} for the schema that checks fields such as `info` and `rows`
   * @category models
   */
  export interface Encoded {
    readonly info: XlsxSheetInfo.Encoded
    readonly rows?: ReadonlyArray<XlsxRow.Encoded>
    readonly merges?: ReadonlyArray<XlsxRange.Encoded>
    readonly hiddenColumns?: ReadonlyArray<XlsxColumn.Encoded>
  }
}

/**
 * What kind of part was read past
 *
 * **Details**
 *
 * What kind of part a workbook held that this package does not model.
 *
 * @see {@link XlsxDroppedKind.Encoded} for the input alternatives including `"Theme"` and `"Styles"`
 * @category models
 */
export const XlsxDroppedKind = LiteralKit([
  "Theme",
  "Styles",
  "Drawing",
  "Chart",
  "Comments",
  "Table",
  "Pivot",
  "Macros",
  "ExternalLink",
  "Properties",
  "Other"
]).pipe($I.annotate("XlsxDroppedKind", { description: "What kind of part was read past" }))

export type XlsxDroppedKind = typeof XlsxDroppedKind.Type

export declare namespace XlsxDroppedKind {
  /**
   * `XlsxDroppedKind` on the wire.
   *
   * @see {@link XlsxDroppedKind} for the schema that distinguishes the cases including `"Theme"` and `"Styles"`
   * @category models
   */
  export type Encoded =
    | "Theme"
    | "Styles"
    | "Drawing"
    | "Chart"
    | "Comments"
    | "Table"
    | "Pivot"
    | "Macros"
    | "ExternalLink"
    | "Properties"
    | "Other"
}

/**
 * A part that was read past and is not written back
 *
 * **Details**
 *
 * A part the workbook held that this package does not model, and so does not write back.
 *
 * @see {@link XlsxDroppedPart.Encoded} for the `path` and `kind` fields
 * @category models
 */
export class XlsxDroppedPart extends S.Opaque<XlsxDroppedPart, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.check(S.isMaxLength(1024)).pipe(S.annotateKey({ description: "The part's path in the archive" })),
    kind: XlsxDroppedKind.pipe(S.annotateKey({ description: "What kind of part it is" }))
  }).pipe($I.annotate("XlsxDroppedPart", { description: "A part that was read past and is not written back" }))
) {}

export declare namespace XlsxDroppedPart {
  /**
   * `XlsxDroppedPart` on the wire.
   *
   * @see {@link XlsxDroppedPart} for the schema that checks the `path` and `kind` fields
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly kind: XlsxDroppedKind.Encoded
  }
}

/**
 * A workbook's values, sheet by sheet
 *
 * **Details**
 *
 * A workbook: the decoded side of every codec of this package. Sheet names are unique without regard to case.
 *
 * @see {@link XlsxWorkbook.Encoded} for fields such as `dateSystem` and `sheets`
 * @see {@link XlsxSheetNameKey} for how the workbook compares sheet names without regard to case
 * @category models
 */
export class XlsxWorkbook extends S.Opaque<XlsxWorkbook, { readonly brand: unique symbol }>()(
  S.Struct({
    dateSystem: XlsxDateSystem.pipe(
      S.annotateKey({ description: "The day the workbook's date serials count from" }),
      S.withConstructorDefault(Effect.succeed("Date1900" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("Date1900" as const))
    ),
    sheets: S.NonEmptyArray(XlsxWorksheet.annotateKey({ description: "One sheet" }))
      .check(
        uniqueBy(
          (sheet: { readonly info: { readonly name: string } }) => XlsxSheetNameKey.decodeOption(sheet.info.name),
          "sheets with no name twice, whatever the case"
        )
      )
      .pipe(S.annotateKey({ description: "The sheets, in the workbook's order" })),
    dropped: S.Array(XlsxDroppedPart.annotateKey({ description: "One part" })).pipe(
      S.annotateKey({ description: "Parts the file held that are not modelled and not written back" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  })
    .check(datesFitSystem)
    .pipe($I.annotate("XlsxWorkbook", { description: "A workbook's values, sheet by sheet" }))
) {
  /**
   * The workbook as a file gives it back, which is what a write followed by a read returns: rows in rising order,
   * each row's cells in rising column order and in their canonical form, no cell that holds nothing and has no
   * formula, merged ranges with their top-left corner first, hidden columns in rising order, each sheet's declared
   * extent the extent of what it writes, number format ids as a written file numbers them (Excel's own id for a
   * built-in code, 164 and up for the others in the order they are met), and no dropped part.
   */
  static readonly canonical = (workbook: Pick<XlsxWorkbook, "dateSystem" | "sheets">): XlsxWorkbook => {
    const ids = MutableHashMap.empty<string, number>()
    let next = FIRST_CUSTOM_FORMAT
    const idOf = (code: string): number => {
      const known = ids.pipe(
        MutableHashMap.get(code),
        O.orElse(() => R.get(builtinIds, code))
      )
      if (O.isSome(known)) return known.value
      const id = next
      next += 1
      MutableHashMap.set(ids, code, id)
      return id
    }
    const sheets = A.map(workbook.sheets, (sheet) => {
      const rows = A.map(A.sort(sheet.rows, byRowNumber), (row) =>
        XlsxRow.make({
          number: row.number,
          hidden: row.hidden,
          cells: A.map(A.sort(A.filter(row.cells, isWritten), byColumn), (cell) => {
            const canonical = XlsxCell.canonical(cell)
            return XlsxCell.make({
              column: canonical.column,
              value: canonical.value,
              formula: canonical.formula,
              format: XlsxNumberFormat.make({ id: idOf(canonical.format.code), code: canonical.format.code })
            })
          })
        })
      )
      return XlsxWorksheet.make({
        info: XlsxSheetInfo.make({
          name: sheet.info.name,
          state: sheet.info.state,
          declared: XlsxWorksheet.written({ rows })
        }),
        rows,
        merges: A.map(sheet.merges, XlsxRange.ordered),
        hiddenColumns: A.sort(sheet.hiddenColumns, Order.Number)
      })
    })
    return XlsxWorkbook.make({ dateSystem: workbook.dateSystem, sheets, dropped: [] })
  }

  /**
   * Whether `canonical` has an id for every custom number format the workbook writes: ids run from 164 to 65,535, so
   * a workbook with more distinct custom codes than that cannot be written. Ask it before `canonical`, which numbers
   * the codes and has no id past the last.
   */
  static readonly formatsFit = (workbook: Pick<XlsxWorkbook, "sheets">): boolean => {
    const cells = Iterable.flatMap(workbook.sheets, (sheet) => Iterable.flatMap(sheet.rows, (row) => row.cells))
    const codes = Iterable.map(Iterable.filter(cells, isWritten), (cell) => XlsxCell.canonical(cell).format.code)
    const custom = HashSet.fromIterable(Iterable.filter(codes, (code) => O.isNone(R.get(builtinIds, code))))
    return HashSet.size(custom) <= LAST_FORMAT_ID - FIRST_CUSTOM_FORMAT + 1
  }

  /** The sheet of a name, whatever the case, when the workbook has it. */
  static readonly sheet: {
    /**
     * Data-first. Looking up a sheet without matching case.
     *
     * **Example** (Looking up a sheet without matching case)
     *
     * ```ts
     * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
     * import * as O from "effect/Option"
     *
     * const sheet = XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name: "Parts" }) })
     * const book = XlsxWorkbook.make({ sheets: [sheet] })
     * O.getOrThrow(XlsxWorkbook.sheet(book, "parts")).info.name // => "Parts"
     * ```
     */
    (workbook: Pick<XlsxWorkbook, "sheets">, name: string): O.Option<XlsxWorkbook["sheets"][number]>
    /**
     * Data-last. Detecting a missing archive tab.
     *
     * **Example** (Detecting a missing archive tab)
     *
     * ```ts
     * import { XlsxWorkbook, XlsxWorksheet, XlsxSheetInfo } from "@beep/xlsx/XlsxWorkbook"
     * import * as O from "effect/Option"
     *
     * const sheet = XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name: "Parts" }) })
     * const book = XlsxWorkbook.make({ sheets: [sheet] })
     * O.isNone(XlsxWorkbook.sheet("Archive")(book)) // => true
     * ```
     */
    (name: string): (workbook: Pick<XlsxWorkbook, "sheets">) => O.Option<XlsxWorkbook["sheets"][number]>
  } = dual(2, (workbook: Pick<XlsxWorkbook, "sheets">, name: string): O.Option<XlsxWorkbook["sheets"][number]> =>
    findSheetByName(workbook.sheets, name, (sheet) => sheet.info.name)
  )

  /** The sheets a person sees in Excel's tabs. */
  static readonly visible = (workbook: Pick<XlsxWorkbook, "sheets">): ReadonlyArray<XlsxWorkbook["sheets"][number]> =>
    A.filter(workbook.sheets, (sheet) => XlsxSheetState.is.visible(sheet.info.state))

  static readonly is = S.is(XlsxWorkbook)

  static readonly Decoded = S.toType(XlsxWorkbook).pipe(
    withStatics((codec) => ({
      is: S.is(codec)
    }))
  )
}

export declare namespace XlsxWorkbook {
  /**
   * `XlsxWorkbook` on the wire.
   *
   * @see {@link XlsxWorkbook} for the schema that checks fields such as `dateSystem` and `sheets`
   * @category models
   */
  export interface Encoded {
    readonly dateSystem?: XlsxDateSystem.Encoded
    readonly sheets: A.NonEmptyReadonlyArray<XlsxWorksheet.Encoded>
    readonly dropped?: ReadonlyArray<XlsxDroppedPart.Encoded>
  }
}
