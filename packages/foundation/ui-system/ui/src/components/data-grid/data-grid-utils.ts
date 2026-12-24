/**
 * Parses grid cell values, prepares clipboard data and adapts caller-supplied actions. Each table tracks the
 * object URLs it creates so it can revoke them when they are released.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
// Local change: `Option` and `Effect`, for the `try` statements upstream has here.
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type {
  AccessorFn,
  CellSelectionBounds,
  CellSelectionState,
  Column,
  ColumnPinningPosition,
  RowData,
  Table
} from "@tanstack/react-table"
import {
  BaselineIcon,
  CalendarIcon,
  CheckSquareIcon,
  File,
  FileArchive,
  FileAudio,
  FileIcon,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  HashIcon,
  LinkIcon,
  ListChecksIcon,
  ListIcon,
  Presentation,
  TextInitialIcon,
  ToggleRightIcon
} from "lucide-react"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"

import { isoDayOf, readBrowserDateText } from "@inventory/ui/Dates.rules"
import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import type {
  CellPosition,
  ColumnSelectOption,
  ColumnValueReader,
  ColumnVariant,
  ColumnVariantOptions,
  ColumnWindow,
  DataGridColumnMeta,
  FileCellData,
  NavigationDirection,
  RowHeightValue
} from "@inventory/ui/components/data-grid/data-grid-types"

import { $I } from "../../internal/identity.ts"

const DOMAIN_REGEX = /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}.*)?$/
const UNSAFE_PROTOCOL_REGEX = /^(javascript|data|vbscript|file):/i

const TRUTHY_BOOLEANS = HashSet.make("true", "1", "yes", "checked")
const VALID_BOOLEANS = HashSet.make("true", "false", "1", "0", "yes", "no", "checked", "unchecked")

const CELL_KEY_SEPARATOR = "\u001f"
const SCROLLBAR_HITBOX_SIZE = 16

// JSON read and written through Schema: a value JSON cannot write, or text that is not JSON, is `None`.

const isNonEmptyText = (text: string | undefined): text is string => text !== undefined && Str.isNonEmpty(text)

const ROW_HEIGHTS: Record<RowHeightValue, number> = {
  short: 36,
  medium: 56,
  tall: 76,
  "extra-tall": 96
}
const LINE_COUNTS: Record<RowHeightValue, number> = {
  short: 1,
  medium: 2,
  tall: 3,
  "extra-tall": 4
}

/**
 * Write a cell value as text, preserving strings and using empty text when a value cannot be serialized.
 *
 * @category converting
 */
export function stringifyUnknown(value: unknown): string {
  if (value == null) return ""
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value)
  }
  if (value instanceof Date) return value.toISOString()
  // Local change: Schema's JSON writer where upstream has a `try` statement; a value JSON cannot write is "".
  return O.getOrElse(UnknownValue.FromJson.encodeUnknownOption(value), () => "")
}

/**
 * A step of the grid's that the browser or a screen callback refused
 *
 * **Details**
 *
 * Local change: a step of the grid's that the browser or a callback the screen gave refused (a clipboard read or
 * write, a row made, a file uploaded or deleted). Kept whole for the log; the person reads the grid's own sentence
 * for the step, never the error's own text, which can hold a provider's message or a path. The encoded failure retains its tag and cause.
 *
 * @see {@link GridActionFailed.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class GridActionFailed extends S.TaggedError<GridActionFailed, { readonly brand: unique symbol }>(
  $I.id("GridActionFailed")
)(
  "GridActionFailed",
  {
    cause: S.Defect({ includeStack: true }).annotateKey({ description: "What the browser or the callback threw" })
  },
  { description: "A step of the grid's that the browser or a screen callback refused" }
) {}

export declare namespace GridActionFailed {
  /**
   * The encoded form accepted by the `GridActionFailed` schema, with `cause`.
   *
   * @see {@link GridActionFailed} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GridActionFailed"
    readonly cause: S.Json
  }
}

/**
 * Local change: what a refused step leaves: its tag logged at Warn, and the grid's `sentence` for the step as the
 * failure the notice shows.
 *
 * @category programs
 */
export const saidInstead: {
  /**
   * Data-last. Using the same notice for a failed paste.
   *
   * **Example** (Using the same notice for a failed paste)
   *
   * ```ts
   * import { saidInstead } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { GridActionFailed } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import * as Effect from "effect/Effect"
   *
   * const refusal = GridActionFailed.make({ cause: new Error("Clipboard unavailable") })
   * const result = saidInstead("Paste could not finish")(refusal)
   * result.pipe(Effect.flip, Effect.runSync) // => "Paste could not finish"
   * ```
   */
  (sentence: string): (failed: GridActionFailed) => Effect.Effect<never, string>
  /**
   * Data-first. Substituting the screen notice for a low-level failure.
   *
   * **Example** (Substituting the screen notice for a low-level failure)
   *
   * ```ts
   * import { saidInstead } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { GridActionFailed } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import * as Effect from "effect/Effect"
   *
   * const refusal = GridActionFailed.make({ cause: new Error("Write rejected") })
   * const result = saidInstead(refusal, "Save the row again")
   * result.pipe(Effect.flip, Effect.runSync) // => "Save the row again"
   * ```
   */
  (failed: GridActionFailed, sentence: string): Effect.Effect<never, string>
} = dual(2, (failed: GridActionFailed, sentence: string): Effect.Effect<never, string> =>
  Effect.logWarning(sentence).pipe(
    Effect.annotateLogs("error.type", failed.name),
    Effect.andThen(Effect.fail(sentence))
  )
)

/**
 * Local change: grid callbacks may finish inline or return an Effect. A synchronous throw is said with the grid's
 * `sentence` for the step with a log of the failure tag. A typed failure reaches the notice in the screen's own words.
 * Callbacks start inside the event that asked for them.
 *
 * @category programs
 */
export const settle: {
  /**
   * Data-last. Preserving a callback’s typed refusal.
   *
   * **Example** (Preserving a callback’s typed refusal)
   *
   * ```ts
   * import { settle } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import * as Effect from "effect/Effect"
   *
   * const result = settle("Update failed")(() => Effect.fail("Quantity must be positive"))
   * result.pipe(Effect.flip, Effect.runSync) // => "Quantity must be positive"
   * ```
   */
  (sentence: string): <T>(run: () => T | Effect.Effect<T, string>) => Effect.Effect<T, string>
  /**
   * Data-first. Reading an inline callback result through the grid effect.
   *
   * **Example** (Reading an inline callback result through the grid effect)
   *
   * ```ts
   * import { settle } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import * as Effect from "effect/Effect"
   *
   * Effect.runSync(settle(() => 12, "Update failed")) // => 12
   * ```
   */
  <T>(run: () => T | Effect.Effect<T, string>, sentence: string): Effect.Effect<T, string>
} = dual(2, <T>(run: () => T | Effect.Effect<T, string>, sentence: string): Effect.Effect<T, string> =>
  Effect.try({ try: run, catch: (cause) => GridActionFailed.make({ cause }) }).pipe(
    Effect.catchTag("GridActionFailed", saidInstead(sentence)),
    Effect.flatMap(toEffect)
  )
)

const toEffect = <T>(running: T | Effect.Effect<T, string>): Effect.Effect<T, string> =>
  Effect.isEffect(running) ? running : Effect.succeed(running)

/**
 * Local change: one file of a file cell, as the grid reads it wherever an entry comes in (a paste, a stored cell, a
 * filter's options): text id, name and type, a size that is a count of bytes, and a URL that is text when there is
 * one. An entry that does not read is left out where it enters; the entries that read are kept.
 */
class FileCellEntry extends S.Opaque<FileCellEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "The file's id in its cell" }),
    name: S.String.annotateKey({ description: "The file's name" }),
    size: S.Finite.check(S.isGreaterThanOrEqualTo(0)).annotateKey({ description: "The file's size, in bytes" }),
    type: S.String.annotateKey({ description: "The file's media type" }),
    url: S.String.pipe(S.UndefinedOr, S.optionalKey).annotateKey({
      description: "Where the file is, when it has a URL"
    })
  }).pipe($I.annotate("FileCellEntry", { description: "One file of a file cell, as the grid reads it" }))
) {
  static readonly is = S.is(FileCellEntry)
}

/** `FileCellEntry` as it is encoded. */
declare namespace FileCellEntry {
  export interface Encoded {
    readonly id: string
    readonly name: string
    readonly size: number
    readonly type: string
    readonly url?: string | undefined
  }
}

/**
 * Check that a file entry has an ID, a name, a media type and a finite nonnegative byte count.
 *
 * @category predicates
 */
export function getIsFileCellData(item: unknown): item is FileCellData {
  return FileCellEntry.is(item)
}

/**
 * Turn the raw value into the text used by a plain cell.
 *
 * @category converting
 */
export function getTextCellValue(value: unknown): string {
  return stringifyUnknown(value)
}

/**
 * Read a finite number from a numeric value or nonblank numeric text, returning null on failure.
 *
 * @category converting
 */
export function getNumberCellValue(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value !== "string" || Str.isEmpty(Str.trim(value))) return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

let defaultNumberFormat: Intl.NumberFormat | null = null
const numberFormatCache = new WeakMap<Intl.NumberFormatOptions, Intl.NumberFormat>()

type NumberFormatOptions = { readonly format?: Intl.NumberFormatOptions | undefined }

/**
 * Format a number using the column’s locale-aware number options.
 *
 * @category formatting
 */
export const formatNumberForDisplay: {
  /**
   * Data-last. Sharing a fixed digit width across cells.
   *
   * **Example** (Sharing a fixed digit width across cells)
   *
   * ```ts
   * import { formatNumberForDisplay } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * const display = formatNumberForDisplay({ format: { minimumIntegerDigits: 3, numberingSystem: "latn" } })
   * display(7) // => "007"
   * ```
   */
  (options: NumberFormatOptions): (value: number) => string
  /**
   * Data-first. Hiding the fractional part of a rounded cell value.
   *
   * **Example** (Hiding the fractional part of a rounded cell value)
   *
   * ```ts
   * import { formatNumberForDisplay } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * formatNumberForDisplay(42.2, { format: { maximumFractionDigits: 0, numberingSystem: "latn" } }) // => "42"
   * ```
   */
  (value: number, options: NumberFormatOptions): string
} = dual(2, (value: number, { format: options }: NumberFormatOptions): string => {
  if (options === undefined) {
    defaultNumberFormat ??= new Intl.NumberFormat()
    return defaultNumberFormat.format(value)
  }
  let formatter = numberFormatCache.get(options)
  if (formatter === undefined) {
    formatter = new Intl.NumberFormat(undefined, options)
    numberFormatCache.set(options, formatter)
  }
  return formatter.format(value)
})

/**
 * Recognize a checked cell from a boolean, a supported truthy spelling or the number one.
 *
 * @category predicates
 */
export function getBooleanCellValue(value: unknown): boolean {
  if (typeof value === "boolean") return value
  if (typeof value === "string") {
    return HashSet.has(TRUTHY_BOOLEANS, Str.toLowerCase(value))
  }
  return value === 1
}

/**
 * Keep an existing date string or convert a valid Date into the cell’s calendar-date text.
 *
 * @category converting
 */
export function getDateCellValue(value: unknown): string {
  if (typeof value === "string") return value
  if (value instanceof Date) {
    return S.decodeOption(S.DateTimeUtcFromDate)(value).pipe(
      O.map(DateTime.withDateUtc(formatDateToString)),
      O.getOrElse(() => "")
    )
  }
  return ""
}

/**
 * Read the selected option when the stored value is a string.
 *
 * @category getters
 */
export function getOptionCellValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

/**
 * Keep the string options in a multi-select cell, ignoring other entries.
 *
 * @category getters
 */
export function getOptionsCellValue(value: unknown): string[] {
  if (!A.isArray(value)) return []
  return A.filter(value, P.isString)
}

/**
 * Read valid file entries from an array, preserving their order.
 *
 * @category getters
 */
export function getFilesCellValue(value: unknown): FileCellData[] {
  return A.isArray(value) ? A.filter(value, getIsFileCellData) : []
}

/**
 * Choose the reset value for a cell, such as an empty array for files or false for a checkbox.
 *
 * @category constructors
 */
export function getEmptyCellValue(variant: ColumnVariant | undefined): unknown {
  if (variant === "multi-select" || variant === "file") return []
  if (variant === "number" || variant === "date" || variant === "select") {
    return null
  }
  if (variant === "boolean") return false
  return ""
}

/**
 * Produce clipboard text for a cell, using JSON for file lists and multiple selections.
 *
 * @category converting
 */
export const serializeCellValue: {
  /**
   * Data-last. Copying an empty numeric cell as blank text.
   *
   * **Example** (Copying an empty numeric cell as blank text)
   *
   * ```ts
   * import { serializeCellValue } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * serializeCellValue("number")(null) // => ""
   * ```
   */
  (variant: ColumnVariant | undefined): (value: unknown) => string
  /**
   * Data-first. Copying multiple choices as JSON.
   *
   * **Example** (Copying multiple choices as JSON)
   *
   * ```ts
   * import { serializeCellValue } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * serializeCellValue(["blue", "green"], "multi-select") // => '["blue","green"]'
   * ```
   */
  (value: unknown, variant: ColumnVariant | undefined): string
} = dual(2, (value: unknown, variant: ColumnVariant | undefined): string => {
  if (variant === "file" || variant === "multi-select") {
    return P.isTruthy(value) ? O.getOrElse(UnknownValue.FromJson.encodeUnknownOption(value), () => "") : ""
  }
  return stringifyUnknown(value)
})

// Local change: the column variants and the directions of a move as LiteralKits, and the column meta read with
// `effect/Match`, so the grid branches on them without a `switch`. The meta is matched, not modelled as a schema: its
// variants hold React components and number formats, and a column may leave `variant` out.
/**
 * The display and editing variants a grid column can use.
 *
 * @see {@link ColumnVariants.Encoded} for the `ColumnVariant` input
 * @category models
 */
export const ColumnVariants = LiteralKit([
  "text",
  "long-text",
  "url",
  "date",
  "number",
  "boolean",
  "select",
  "multi-select",
  "file"
]).pipe($I.annotate("ColumnVariants", { description: "The display and editing variants a grid column can use." }))
export type ColumnVariants = typeof ColumnVariants.Type

export declare namespace ColumnVariants {
  /**
   * The variant names used in grid configuration.
   *
   * @see {@link ColumnVariants} for the schema that checks the `ColumnVariant` input
   * @category models
   */
  export type Encoded = ColumnVariant
}

/**
 * The directions a keyboard action can move through a grid.
 *
 * @see {@link NavigationDirections.Encoded} for the `NavigationDirection` input
 * @category models
 */
export const NavigationDirections = LiteralKit([
  "up",
  "down",
  "left",
  "right",
  "home",
  "end",
  "ctrl+up",
  "ctrl+down",
  "ctrl+home",
  "ctrl+end",
  "pageup",
  "pagedown",
  "pageleft",
  "pageright",
  "tab",
  "shift+tab"
]).pipe(
  $I.annotate("NavigationDirections", { description: "The directions a keyboard action can move through a grid." })
)

export type NavigationDirections = typeof NavigationDirections.Type

export declare namespace NavigationDirections {
  /**
   * The direction names used in grid keyboard navigation.
   *
   * @see {@link NavigationDirections} for the schema that checks the `NavigationDirection` input
   * @category models
   */
  export type Encoded = NavigationDirection
}

type PastedValue = { value: unknown } | null

/**
 * Interpret clipboard text according to the destination column’s editor.
 *
 * @category converting
 */
export const parsePastedCellValue: {
  /**
   * Data-last. Rejecting unrecognized checkbox text.
   *
   * **Example** (Rejecting unrecognized checkbox text)
   *
   * ```ts
   * import { parsePastedCellValue } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * parsePastedCellValue({ variant: "boolean" })("perhaps") // => null
   * ```
   */
  (meta: DataGridColumnMeta | undefined): (text: string) => PastedValue
  /**
   * Data-first. Reading a quantity from the clipboard.
   *
   * **Example** (Reading a quantity from the clipboard)
   *
   * ```ts
   * import { parsePastedCellValue } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * parsePastedCellValue("12.5", { variant: "number" }) // => ({ value: 12.5 })
   * ```
   */
  (text: string, meta: DataGridColumnMeta | undefined): PastedValue
} = dual(2, (text: string, meta: DataGridColumnMeta | undefined): PastedValue =>
  Match.value(meta).pipe(
    Match.when({ variant: "number" }, (): PastedValue => {
      if (Str.isEmpty(text)) return { value: null }
      return O.liftPredicate(Number.parseFloat(text), (num) => !Number.isNaN(num)).pipe(
        O.map((value) => ({ value })),
        O.getOrNull
      )
    }),
    Match.when({ variant: "boolean" }, (): PastedValue => {
      if (Str.isEmpty(text)) return { value: false }
      const lower = Str.toLowerCase(text)
      return HashSet.has(VALID_BOOLEANS, lower) ? { value: HashSet.has(TRUTHY_BOOLEANS, lower) } : null
    }),
    Match.when({ variant: "date" }, (): PastedValue => {
      if (Str.isEmpty(text)) return { value: null }
      return O.match(readBrowserDateText(text), {
        onNone: () => null,
        onSome: (instant) => ({ value: DateTime.toDateUtc(instant) })
      })
    }),
    Match.when({ variant: "select" }, (meta): PastedValue => {
      if (Str.isEmpty(text)) return { value: null }
      const matched = matchSelectOption(text, meta.options)
      return isNonEmptyText(matched) ? { value: matched } : null
    }),
    Match.when({ variant: "multi-select" }, (meta): PastedValue => {
      const values = parseMultiSelectValues(text)
      const validated = A.flatMap(values, (item) => {
        const matched = matchSelectOption(item, meta.options)
        return isNonEmptyText(matched) ? [matched] : []
      })
      return A.isReadonlyArrayNonEmpty(values) && A.isReadonlyArrayEmpty(validated) ? null : { value: validated }
    }),
    Match.when({ variant: "file" }, (): PastedValue => {
      if (Str.isEmpty(text)) return { value: [] }
      // Local change: Schema's JSON reader where upstream has a `try` statement; text that is not JSON is refused.
      const read = UnknownValue.FromJson.decodeUnknownOption(text)
      if (O.isNone(read)) return null
      const parsed = read.value
      if (!A.isArray(parsed)) return null
      const validFiles = A.filter(parsed, getIsFileCellData)
      return A.isReadonlyArrayNonEmpty(parsed) && A.isReadonlyArrayEmpty(validFiles) ? null : { value: validFiles }
    }),
    Match.when({ variant: "url" }, (): PastedValue => {
      if (Str.isEmpty(text)) return { value: "" }
      if (text[0] === "[" || text[0] === "{") return null
      // Local change: `Option.liftThrowable` where upstream has a `try` statement; text that is no URL may be a domain.
      if (O.isSome(O.liftThrowable(() => new URL(text))())) return { value: text }
      return DOMAIN_REGEX.test(text) ? { value: text } : null
    }),
    Match.orElse((): PastedValue => ({ value: Str.isNonEmpty(text) ? parseTextValue(text) : "" }))
  )
)

/**
 * Split pasted tabular text into rows and cells, including quoted fields with embedded tabs or newlines.
 *
 * @category converting
 */
export const parseTsv: {
  /**
   * Data-last. Preserving a tab inside a quoted field.
   *
   * **Example** (Preserving a tab inside a quoted field)
   *
   * ```ts
   * import { parseTsv } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * parseTsv(2)('"Unit\tprice"\tQty') // => [["Unit\tprice", "Qty"]]
   * ```
   */
  (fallbackColumnCount: number): (text: string) => string[][]
  /**
   * Data-first. Splitting pasted columns at a tab.
   *
   * **Example** (Splitting pasted columns at a tab)
   *
   * ```ts
   * import { parseTsv } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * parseTsv("SKU\tQty", 2) // => [["SKU", "Qty"]]
   * ```
   */
  (text: string, fallbackColumnCount: number): string[][]
} = dual(2, (text: string, fallbackColumnCount: number): string[][] => {
  if (Str.startsWith('"')(text) || Str.includes('\t"')(text)) {
    const rows: string[][] = []
    let currentRow: string[] = []
    let currentField = ""
    let inQuotes = false
    let i = 0
    const pushRow = () => {
      currentRow.push(currentField)
      if (currentRow.length > 1 || A.some(currentRow, Str.isNonEmpty)) {
        rows.push(currentRow)
      }
      currentRow = []
      currentField = ""
    }

    while (i < text.length) {
      const char = text[i]
      const nextChar = text[i + 1]

      if (inQuotes) {
        if (char === '"' && nextChar === '"') {
          currentField += '"'
          i += 2
        } else if (char === '"') {
          inQuotes = false
          i++
        } else {
          currentField += char
          i++
        }
      } else {
        if (char === '"' && Str.isEmpty(currentField)) {
          inQuotes = true
          i++
        } else if (char === "\t") {
          currentRow.push(currentField)
          currentField = ""
          i++
        } else if (char === "\n") {
          pushRow()
          i++
        } else if (char === "\r" && nextChar === "\n") {
          pushRow()
          i += 2
        } else {
          currentField += char
          i++
        }
      }
    }

    pushRow()
    return rows
  }

  const lines = A.map(Str.split(text, "\n"), (l) => Str.replace(/\r$/, "")(l))
  let maxTabCount = 0
  for (const line of lines) {
    const n = countTabs(line)
    if (n > maxTabCount) maxTabCount = n
  }
  const columnCount = maxTabCount > 0 ? maxTabCount + 1 : fallbackColumnCount
  if (columnCount <= 0) return []

  const expectedTabCount = columnCount - 1
  const rows: string[][] = []
  let buf = ""
  let bufTabCount = 0

  for (const line of lines) {
    const tc = countTabs(line)

    if (tc === expectedTabCount) {
      if (Str.isNonEmpty(buf) && bufTabCount === expectedTabCount) rows.push(Str.split(buf, "\t"))
      buf = ""
      bufTabCount = 0
      rows.push(Str.split(line, "\t"))
    } else {
      buf = Str.isNonEmpty(buf) ? `${buf}\n${line}` : line
      bufTabCount += tc
      if (bufTabCount === expectedTabCount) {
        rows.push(Str.split(buf, "\t"))
        buf = ""
        bufTabCount = 0
      }
    }
  }

  if (Str.isNonEmpty(buf) && bufTabCount === expectedTabCount) rows.push(Str.split(buf, "\t"))

  return A.isReadonlyArrayNonEmpty(rows) ? rows : A.map(A.filter(lines, Str.isNonEmpty), (l) => Str.split(l, "\t"))
})

/**
 * Combine row and column identifiers into a key for locating the cell.
 *
 * @category converting
 */
export const getCellKey: {
  /**
   * Data-last. Identifying cells in the same column across rows.
   *
   * **Example** (Identifying cells in the same column across rows)
   *
   * ```ts
   * import { getCellKey, parseCellKey } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * const key = getCellKey("price")
   * parseCellKey(key("row-2")).rowId // => "row-2"
   * ```
   */
  (columnId: string): (rowId: string) => string
  /**
   * Data-first. Recovering the column from a stored cell key.
   *
   * **Example** (Recovering the column from a stored cell key)
   *
   * ```ts
   * import { getCellKey, parseCellKey } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * parseCellKey(getCellKey("row-7", "unit")).columnId // => "unit"
   * ```
   */
  (rowId: string, columnId: string): string
} = dual(2, (rowId: string, columnId: string): string => `${rowId}${CELL_KEY_SEPARATOR}${columnId}`)

/**
 * Recover the row and column identifiers from a cell key, returning empty identifiers when the separator is absent.
 *
 * @category converting
 */
export function parseCellKey(cellKey: string): CellPosition {
  return O.match(Str.indexOf(CELL_KEY_SEPARATOR)(cellKey), {
    onNone: (): CellPosition => ({ rowId: "", columnId: "" }),
    onSome: (separatorIndex): CellPosition => ({
      rowId: Str.slice(0, separatorIndex)(cellKey),
      columnId: Str.slice(separatorIndex + CELL_KEY_SEPARATOR.length)(cellKey)
    })
  })
}

/**
 * Encode the column spans that intersect one row so a change in its selection can be detected.
 *
 * @category converting
 */
export const getRowCellSelectionKey: {
  /**
   * Data-last. Ignoring a selection that excludes the row.
   *
   * **Example** (Ignoring a selection that excludes the row)
   *
   * ```ts
   * import { getRowCellSelectionKey } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * const bounds = [{ minRowIndex: 2, maxRowIndex: 4, minColumnIndex: 1, maxColumnIndex: 3 }]
   * getRowCellSelectionKey(5)(bounds) // => ""
   * ```
   */
  (rowIndex: number): (bounds: CellSelectionBounds[]) => string
  /**
   * Data-first. Including the last row of a selected rectangle.
   *
   * **Example** (Including the last row of a selected rectangle)
   *
   * ```ts
   * import { getRowCellSelectionKey } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * const bounds = [{ minRowIndex: 2, maxRowIndex: 4, minColumnIndex: 1, maxColumnIndex: 3 }]
   * getRowCellSelectionKey(bounds, 4) // => "1:3,"
   * ```
   */
  (bounds: CellSelectionBounds[], rowIndex: number): string
} = dual(2, (bounds: CellSelectionBounds[], rowIndex: number): string => {
  let key = ""
  for (const bound of bounds) {
    const before = rowIndex < bound.minRowIndex
    if (before || rowIndex > bound.maxRowIndex) continue
    key += `${bound.minColumnIndex}:${bound.maxColumnIndex},`
  }
  return key
})

/**
 * Read the anchor of the active selection or return null when no cell is selected.
 *
 * @category getters
 */
export function getFocusedCellPosition(ranges: CellSelectionState): CellPosition | null {
  const range = getActiveCellRange(ranges)
  return range !== null ? { rowId: range.anchorRowId, columnId: range.anchorColumnId } : null
}

/**
 * Read the moving end of the active selection or return null when no range is active.
 *
 * @category getters
 */
export function getSelectionEdgePosition(ranges: CellSelectionState): CellPosition | null {
  const range = getActiveCellRange(ranges)
  return range !== null ? { rowId: range.focusRowId, columnId: range.focusColumnId } : null
}

/**
 * Tell whether the selection has several ranges or extends beyond a single cell.
 *
 * @category predicates
 */
export function getHasCellRangeSelection(ranges: CellSelectionState) {
  const range = getActiveCellRange(ranges)
  if (range === null) return false

  return ranges.length > 1 || range.anchorRowId !== range.focusRowId || range.anchorColumnId !== range.focusColumnId
}

/**
 * Display the table’s rendered value as plain cell text.
 *
 * @category formatting
 */
export function renderDefaultCell(context: { renderValue: () => unknown }) {
  return getTextCellValue(context.renderValue())
}

/**
 * Recognize a column with its own cell renderer and no built-in editor variant.
 *
 * @category predicates
 */
export function getHasCustomCell<TData extends RowData>(column: Column<DataGridFeatures, TData>) {
  const { cell, meta } = column.columnDef

  return meta?.variant === undefined && cell !== undefined && cell !== renderDefaultCell
}

// Local patch: a column with both `meta.variant` and its own `cell` shows that `cell` while the person is not
// editing (a proposed value, a unit after the number) and the variant's editor while they are.
/**
 * Recognize a column that combines its own display renderer with a built-in editor.
 *
 * @category predicates
 */
export function getHasCustomDisplay<TData extends RowData>(column: Column<DataGridFeatures, TData>) {
  const { cell, meta } = column.columnDef

  return meta?.variant !== undefined && cell !== undefined && cell !== renderDefaultCell
}

/**
 * Check whether cell selection is enabled, treating an unspecified setting as enabled.
 *
 * @category predicates
 */
export function getIsDataColumn<TData extends RowData>(column: Column<DataGridFeatures, TData> | undefined) {
  return column?.columnDef.enableCellSelection !== false
}

/**
 * Build a reader that applies the column accessor to a row’s original data and index.
 *
 * @category constructors
 */
export function getColumnValueReader<TData extends RowData>(
  column: { accessorFn?: AccessorFn<TData> } | undefined
): ColumnValueReader<TData> {
  const accessorFn = column?.accessorFn

  return (row) => accessorFn?.(row.original, row.index)
}

/**
 * Read the column label, falling back to its text header and then its identifier.
 *
 * @category getters
 */
export function getColumnLabel<TData extends RowData, TValue = unknown>(
  column: Column<DataGridFeatures, TData, TValue>
): string {
  const { header, meta } = column.columnDef
  if (isNonEmptyText(meta?.label)) return meta.label

  return typeof header === "string" ? header : column.id
}

/**
 * Read the editor options only when the column uses the requested variant.
 *
 * @category getters
 */
export const getColumnVariantOptions: {
  /**
   * Data-last. Ignoring number settings for a file editor.
   *
   * **Example** (Ignoring number settings for a file editor)
   *
   * ```ts
   * import { getColumnVariantOptions } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   * import * as O from "effect/Option"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [{ qty: 1 }, { qty: 2 }], columns: [{ id: "qty", accessorKey: "qty", meta: { variant: "number", min: 0 } }] })
   * const column = O.getOrThrow(O.fromUndefinedOr(table.getColumn("qty")))
   * getColumnVariantOptions("file")(column) // => null
   * ```
   */
  <TVariant extends keyof ColumnVariantOptions>(
    variant: TVariant
  ): <TData extends RowData>(column: Column<DataGridFeatures, TData>) => ColumnVariantOptions[TVariant] | null
  /**
   * Data-first. Reading the lower bound of a number editor.
   *
   * **Example** (Reading the lower bound of a number editor)
   *
   * ```ts
   * import { getColumnVariantOptions } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   * import * as O from "effect/Option"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [{ qty: 1 }, { qty: 2 }], columns: [{ id: "qty", accessorKey: "qty", meta: { variant: "number", min: 0 } }] })
   * const column = O.getOrThrow(O.fromUndefinedOr(table.getColumn("qty")))
   * getColumnVariantOptions(column, "number")?.min // => 0
   * ```
   */
  <TData extends RowData, TVariant extends keyof ColumnVariantOptions>(
    column: Column<DataGridFeatures, TData>,
    variant: TVariant
  ): ColumnVariantOptions[TVariant] | null
} = dual(
  2,
  <TData extends RowData, TVariant extends keyof ColumnVariantOptions>(
    column: Column<DataGridFeatures, TData>,
    variant: TVariant
  ): ColumnVariantOptions[TVariant] | null => {
    const meta = column.columnDef.meta
    return meta?.variant === variant ? (meta as ColumnVariantOptions[TVariant]) : null
  }
)

/**
 * Find the display name and icon for the column’s configured editor.
 *
 * @category getters
 */
export function getColumnVariantLabel(meta?: DataGridColumnMeta): {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
  label: string
} | null {
  if (meta?.variant === undefined) return null
  return ColumnVariants.match(meta.variant, {
    text: () => ({ label: "Short text", icon: BaselineIcon }),
    "long-text": () => ({ label: "Long text", icon: TextInitialIcon }),
    number: () => ({ label: "Number", icon: HashIcon }),
    url: () => ({ label: "URL", icon: LinkIcon }),
    boolean: () =>
      meta.variant === "boolean" && meta.control === "switch"
        ? { label: "Switch", icon: ToggleRightIcon }
        : { label: "Checkbox", icon: CheckSquareIcon },
    select: () => ({ label: "Select", icon: ListIcon }),
    "multi-select": () => ({ label: "Multi-select", icon: ListChecksIcon }),
    date: () => ({ label: "Date", icon: CalendarIcon }),
    file: () => ({ label: "File", icon: FileIcon })
  })
}

/**
 * Exchange occurrences of two items in a new array while keeping every other position intact.
 *
 * @category combinators
 */
export const swapItems: {
  /**
   * Data-last. Swapping repeated values without changing the input.
   *
   * **Example** (Swapping repeated values without changing the input)
   *
   * ```ts
   * import { swapItems } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * const before = ["A", "B", "A"]
   * const after = swapItems("A", "B")(before)
   * Array.of(before, after) // => [["A", "B", "A"], ["B", "A", "B"]]
   * ```
   */
  <T>(first: T, second: T): (items: T[]) => T[]
  /**
   * Data-first. Moving two selected columns past each other.
   *
   * **Example** (Moving two selected columns past each other)
   *
   * ```ts
   * import { swapItems } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * swapItems(["sku", "name", "qty"], "sku", "qty") // => ["qty", "name", "sku"]
   * ```
   */
  <T>(items: T[], first: T, second: T): T[]
} = dual(3, <T>(items: T[], first: T, second: T): T[] =>
  A.map(items, (item) => {
    if (item === first) return second
    if (item === second) return first
    return item
  })
)

/**
 * Determine which column edges draw borders at the boundary between pinned and scrolling columns.
 *
 * @category getters
 */
export function getColumnBorderVisibility<TData extends RowData>({
  column,
  nextColumn
}: {
  column: Column<DataGridFeatures, TData>
  nextColumn?: Column<DataGridFeatures, TData> | undefined
}) {
  const isPinned = column.getIsPinned()
  const isFirstRightPinnedColumn = isPinned === "end" && column.getIsFirstColumn("end")
  const isLastRightPinnedColumn = isPinned === "end" && column.getIsLastColumn("end")

  const nextIsPinned = nextColumn?.getIsPinned()
  const isBeforeRightPinned = nextIsPinned === "end" && nextColumn?.getIsFirstColumn("end")

  const showEndBorder = isBeforeRightPinned !== true && !isLastRightPinnedColumn
  const showStartBorder = isFirstRightPinnedColumn

  return {
    showEndBorder,
    showStartBorder
  }
}

type WindowedColumnEntry<T> =
  | { type: "column"; item: T; colIndex: number }
  | { type: "spacer"; key: string; size: number }

/**
 * Build the visible column sequence with spacers for gaps in the scrolling window.
 *
 * @category getters
 */
export const getWindowedColumns: {
  /**
   * Data-last. Drawing an empty table without spacer columns.
   *
   * **Example** (Drawing an empty table without spacer columns)
   *
   * ```ts
   * import { getWindowedColumns } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * getWindowedColumns(null)([]) // => []
   * ```
   */
  (columnWindow: ColumnWindow | null): <T>(items: T[]) => WindowedColumnEntry<T>[]
  /**
   * Data-first. Retaining source indices when all columns are visible.
   *
   * **Example** (Retaining source indices when all columns are visible)
   *
   * ```ts
   * import { getWindowedColumns } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * getWindowedColumns(["sku", "qty"], null) // => [{ type: "column", item: "sku", colIndex: 0 }, { type: "column", item: "qty", colIndex: 1 }]
   * ```
   */
  <T>(items: T[], columnWindow: ColumnWindow | null): WindowedColumnEntry<T>[]
} = dual(2, <T>(items: T[], columnWindow: ColumnWindow | null): WindowedColumnEntry<T>[] => {
  if (columnWindow === null) {
    return A.map(items, (item, colIndex): WindowedColumnEntry<T> => ({ type: "column", item, colIndex }))
  }

  const { startCount, centerCount, centerStart, centerEnd } = columnWindow
  const entries: WindowedColumnEntry<T>[] = []

  for (let colIndex = 0; colIndex < startCount; colIndex++) {
    const item = items[colIndex]
    if (item !== undefined) entries.push({ type: "column", item, colIndex })
  }

  let offset = centerStart
  let spacerCount = 0
  for (const windowItem of columnWindow.items) {
    const colIndex = startCount + windowItem.index
    const item = items[colIndex]
    if (item === undefined) continue
    if (windowItem.start > offset) {
      entries.push({
        type: "spacer",
        key: spacerCount++ === 0 ? "spacer-start" : `spacer-${spacerCount}`,
        size: windowItem.start - offset
      })
    }
    entries.push({ type: "column", item, colIndex })
    offset = windowItem.end
  }
  if (centerEnd > offset) {
    entries.push({
      type: "spacer",
      key: "spacer-end",
      size: centerEnd - offset
    })
  }

  for (let colIndex = startCount + centerCount; colIndex < items.length; colIndex++) {
    const item = items[colIndex]
    if (item !== undefined) entries.push({ type: "column", item, colIndex })
  }

  return entries
})

/**
 * Compute the sticky position and offset for a pinned column.
 *
 * @category getters
 */
export function getColumnPinningStyle<TData extends RowData>(
  column: Column<DataGridFeatures, TData>
): React.CSSProperties {
  const isPinned = column.getIsPinned()

  return {
    insetInlineStart: isPinned === "start" ? `${column.getStart("start")}px` : undefined,
    insetInlineEnd: isPinned === "end" ? `${column.getAfter("end")}px` : undefined,
    position: isPinned !== false ? "sticky" : "relative",
    background: "var(--background)",
    width: column.getSize(),
    zIndex: isPinned !== false ? 20 : undefined
  }
}

/**
 * The background tints used for grid cell states.
 *
 * @category constants
 */
export const CELL_TINTS = {
  tinted: "bg-(--cell-tint,var(--background))",
  selected: "[--cell-tint:color-mix(in_srgb,var(--color-primary)_10%,var(--background))]",
  activeSearchMatch: "[--cell-tint:var(--color-warning)]",
  searchMatch: "[--cell-tint:color-mix(in_oklch,var(--color-warning)_40%,var(--background))]",
  darkActiveSearchMatch: "dark:[--cell-tint:var(--color-warning)]",
  darkSearchMatch: "dark:[--cell-tint:color-mix(in_oklch,var(--color-warning)_40%,var(--background))]"
} as const

/**
 * Combine a cell’s width and positioning rules into its layout style.
 *
 * @category getters
 */
export function getCellLayoutStyle({
  width,
  pinned,
  pinnedOffset
}: {
  width: number
  pinned: ColumnPinningPosition
  pinnedOffset: number
}): React.CSSProperties {
  return {
    insetInlineStart: pinned === "start" ? `${pinnedOffset}px` : undefined,
    insetInlineEnd: pinned === "end" ? `${pinnedOffset}px` : undefined,
    position: pinned !== false ? "sticky" : "relative",
    width,
    zIndex: pinned !== false ? 20 : undefined
  }
}

/**
 * Derive the CSS size variable for a header identifier.
 *
 * @category converting
 */
export function getHeaderSizeVar(headerId: string) {
  return getSizeVar(headerId, "header")
}

/**
 * Measure the column’s contents and clamp its fitted width to the allowed range.
 *
 * @category getters
 */
export function getColumnFitSize({
  gridElement,
  columnId,
  minSize,
  maxSize,
  wrapperContentSize = 0
}: {
  gridElement: HTMLElement
  columnId: string
  minSize: number
  maxSize: number
  wrapperContentSize?: number
}): number | null {
  const cellElements = gridElement.querySelectorAll<HTMLElement>(
    `:is([data-slot="data-grid-header-cell"], [data-slot="data-grid-cell"])[data-column-id="${CSS.escape(columnId)}"]`
  )
  if (A.isReadonlyArrayEmpty(A.fromIterable(cellElements))) return null

  let cellChromeSize = 0
  for (const cellElement of cellElements) {
    if (cellElement.dataset.slot !== "data-grid-cell") continue
    cellChromeSize = cellElement.getBoundingClientRect().width - cellElement.clientWidth
    break
  }

  const measurer = document.createElement("div")
  measurer.setAttribute("aria-hidden", "true")
  Object.assign(measurer.style, {
    position: "absolute",
    top: "0",
    insetInlineStart: "0",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    visibility: "hidden",
    pointerEvents: "none",
    contain: "layout style"
  })

  for (const cellElement of cellElements) {
    const clone = cellElement.cloneNode(true) as HTMLElement
    clone.removeAttribute("id")
    Object.assign(clone.style, {
      position: "static",
      width: "max-content",
      minWidth: "0",
      maxWidth: "none"
    })
    for (const element of clone.querySelectorAll<HTMLElement>("*")) {
      element.style.whiteSpace = "nowrap"
      element.style.flexWrap = "nowrap"
      element.style.webkitLineClamp = "unset"
    }
    measurer.append(clone)
  }

  gridElement.append(measurer)
  let contentSize = wrapperContentSize > 0 ? wrapperContentSize + cellChromeSize : 0
  for (const clone of measurer.children) {
    contentSize = Math.max(contentSize, clone.getBoundingClientRect().width)
  }
  measurer.remove()

  const lowerBounded = Math.max(minSize, Math.ceil(contentSize))
  return Math.min(maxSize, lowerBounded)
}

/**
 * Find the row’s position in the displayed model, returning minus one when it is absent.
 *
 * @category getters
 */
export const getRowDisplayIndex: {
  /**
   * Data-last. Reporting a row absent from the grid.
   *
   * **Example** (Reporting a row absent from the grid)
   *
   * ```ts
   * import { getRowDisplayIndex } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [{ qty: 1 }, { qty: 2 }], columns: [{ id: "qty", accessorKey: "qty", meta: { variant: "number", min: 0 } }] })
   * getRowDisplayIndex("missing")(table) // => -1
   * ```
   */
  (rowId: string): <TData extends RowData>(table: Table<DataGridFeatures, TData>) => number
  /**
   * Data-first. Finding the second visible row.
   *
   * **Example** (Finding the second visible row)
   *
   * ```ts
   * import { getRowDisplayIndex } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [{ qty: 1 }, { qty: 2 }], columns: [{ id: "qty", accessorKey: "qty", meta: { variant: "number", min: 0 } }] })
   * getRowDisplayIndex(table, "1") // => 1
   * ```
   */
  <TData extends RowData>(table: Table<DataGridFeatures, TData>, rowId: string): number
} = dual(
  2,
  <TData extends RowData>(table: Table<DataGridFeatures, TData>, rowId: string): number =>
    table.getRowModel().rowsById[rowId]?.getDisplayIndex() ?? -1
)

/**
 * Find the next or preceding tabbable cell, wrapping across rows within the grid.
 *
 * @category getters
 */
export function getTabTargetCell({
  rowIndex,
  columnId,
  columnIds,
  rowCount,
  isBackward,
  getIsColumnTabbable = () => true
}: {
  rowIndex: number
  columnId: string
  columnIds: string[]
  rowCount: number
  isBackward: boolean
  getIsColumnTabbable?: (columnId: string) => boolean
}): { rowIndex: number; columnId: string } | null {
  const colIndex = O.getOrElse(
    A.findFirstIndex(columnIds, (id) => id === columnId),
    () => -1
  )
  if (colIndex === -1 || !A.some(columnIds, getIsColumnTabbable)) return null

  const step = isBackward ? -1 : 1
  let nextRowIndex = rowIndex
  let nextColIndex = colIndex

  while (true) {
    nextColIndex += step
    if (nextColIndex >= columnIds.length) {
      nextColIndex = 0
      nextRowIndex++
    } else if (nextColIndex < 0) {
      nextColIndex = columnIds.length - 1
      nextRowIndex--
    }

    if (nextRowIndex < 0 || nextRowIndex >= rowCount) return null

    const nextColumnId = columnIds[nextColIndex]
    if (isNonEmptyText(nextColumnId) && getIsColumnTabbable(nextColumnId)) {
      return { rowIndex: nextRowIndex, columnId: nextColumnId }
    }
  }
}

const matchSelectOption: {
  (options: ReadonlyArray<Pick<ColumnSelectOption, "value" | "label">>): (value: string) => string | undefined
  (value: string, options: ReadonlyArray<Pick<ColumnSelectOption, "value" | "label">>): string | undefined
} = dual(2, (value: string, options: ReadonlyArray<Pick<ColumnSelectOption, "value" | "label">>): string | undefined =>
  A.findFirst(
    options,
    (o) =>
      o.value === value ||
      Str.toLowerCase(o.value) === Str.toLowerCase(value) ||
      Str.toLowerCase(o.label) === Str.toLowerCase(value)
  ).pipe(
    O.map((o) => o.value),
    O.getOrUndefined
  )
)

function parseMultiSelectValues(text: string): string[] {
  // Local change: Schema's JSON reader where upstream has a `try` statement.
  const parsed = O.getOrUndefined(UnknownValue.FromJson.decodeUnknownOption(text))
  if (A.isArray(parsed)) {
    return A.filter(parsed, P.isString)
  }
  // Falls back to comma-separated values.
  return Str.isNonEmpty(text) ? A.map(Str.split(text, ","), (item) => Str.trim(item)) : []
}

function parseTextValue(text: string): unknown {
  if (ISO_DATE_REGEX.test(text)) {
    const at = readBrowserDateText(text)
    if (O.isSome(at)) return DateTime.withDateUtc(at.value, (date) => date.toLocaleDateString())
  }

  const firstChar = text[0]
  if (firstChar !== "[" && firstChar !== "{" && firstChar !== "t" && firstChar !== "f") {
    return text
  }

  // Local change: Schema's JSON reader where upstream has a `try` statement.
  const read = UnknownValue.FromJson.decodeUnknownOption(text)
  if (O.isNone(read)) {
    const lower = Str.toLowerCase(text)
    if (lower === "true" || lower === "false") {
      return lower === "true" ? "Checked" : "Unchecked"
    }
    return text
  }
  const parsed = read.value
  if (A.isArray(parsed)) {
    if (A.isReadonlyArrayNonEmpty(parsed) && A.every(parsed, getIsFileCellData)) {
      return A.join(
        A.map(parsed, (file) => file.name),
        ", "
      )
    }
    if (A.every(parsed, P.isString)) {
      return A.join(parsed, ", ")
    }
  } else if (typeof parsed === "boolean") {
    return parsed ? "Checked" : "Unchecked"
  }
  return text
}

function countTabs(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) if (s[i] === "\t") n++
  return n
}

function getActiveCellRange(ranges: CellSelectionState) {
  return ranges[ranges.length - 1] ?? null
}

let rootFontScale: number | null = null

/**
 * Read the root font size relative to sixteen pixels, using a scale of one outside a document.
 *
 * @category getters
 */
export function getRootFontScale(): number {
  if (rootFontScale !== null) return rootFontScale
  if (typeof document === "undefined") return 1
  const fontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  rootFontScale = fontSize > 0 ? fontSize / 16 : 1
  window.addEventListener(
    "resize",
    () => {
      rootFontScale = null
    },
    { once: true }
  )
  return rootFontScale
}

/**
 * Convert the chosen row density to a pixel height at the current root font size.
 *
 * @category getters
 */
export function getRowHeightValue(rowHeight: RowHeightValue): number {
  return Math.round(ROW_HEIGHTS[rowHeight] * getRootFontScale())
}

/**
 * Read the number of text lines allowed by a row-height setting.
 *
 * @category getters
 */
export function getLineCount(rowHeight: RowHeightValue): number {
  return LINE_COUNTS[rowHeight]
}

/**
 * Scroll the grid container until the requested cell is visible.
 *
 * @category programs
 */
export function scrollCellIntoView<TData extends RowData>(params: {
  container: HTMLDivElement
  targetCell: HTMLDivElement
  tableRef: React.RefObject<Table<DataGridFeatures, TData> | null>
  viewportOffset: number
  direction?: "left" | "right" | "home" | "end"
  isRtl: boolean
}): void {
  const { container, targetCell, tableRef, direction, viewportOffset, isRtl } = params

  const containerRect = container.getBoundingClientRect()
  const cellRect = targetCell.getBoundingClientRect()

  const hasNegativeScroll = container.scrollLeft < 0
  const isActuallyRtl = isRtl || hasNegativeScroll

  const currentTable = tableRef.current
  const columnId = targetCell.dataset.columnId
  if (isNonEmptyText(columnId) && (currentTable?.getColumn(columnId)?.getIsPinned() ?? false) !== false) return

  const leftPinnedColumns = currentTable?.getStartVisibleLeafColumns() ?? []
  const rightPinnedColumns = currentTable?.getEndVisibleLeafColumns() ?? []

  const leftPinnedWidth = A.reduce(leftPinnedColumns, 0, (sum, c) => sum + c.getSize())
  const rightPinnedWidth = A.reduce(rightPinnedColumns, 0, (sum, c) => sum + c.getSize())

  const viewportLeft = isActuallyRtl
    ? containerRect.left + rightPinnedWidth + viewportOffset
    : containerRect.left + leftPinnedWidth + viewportOffset
  const viewportRight = isActuallyRtl
    ? containerRect.right - leftPinnedWidth - viewportOffset
    : containerRect.right - rightPinnedWidth - viewportOffset

  const isFullyVisible = cellRect.left >= viewportLeft && cellRect.right <= viewportRight

  if (isFullyVisible) return

  const isClippedLeft = cellRect.left < viewportLeft
  const isClippedRight = cellRect.right > viewportRight

  let scrollDelta = 0

  if (direction === undefined) {
    if (isClippedRight) {
      scrollDelta = cellRect.right - viewportRight
    } else if (isClippedLeft) {
      scrollDelta = cellRect.left - viewportLeft
    }
  } else {
    const shouldScrollRight = isActuallyRtl
      ? direction === "right" || direction === "home"
      : direction === "right" || direction === "end"

    if (shouldScrollRight) {
      scrollDelta = cellRect.right - viewportRight
    } else {
      scrollDelta = cellRect.left - viewportLeft
    }
  }

  container.scrollLeft += scrollDelta
}

/**
 * Find the rendered cell for a row and column, excluding preview copies.
 *
 * @category getters
 */
export const getCellElement: {
  /**
   * Data-last. Choosing the editable cell beside its preview copy.
   *
   * **Example** (Choosing the editable cell beside its preview copy)
   *
   * ```ts
   * import { JSDOM } from "jsdom"
   * import { onTestFinished } from "vitest"
   * import { getCellElement } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * const dom = new JSDOM('<div data-slot="data-grid-cell" data-preview data-row-id="r1" data-column-id="cost">Preview</div><div data-slot="data-grid-cell" data-row-id="r1" data-column-id="cost">Editable</div>')
   * onTestFinished(() => dom.window.close())
   * const body = dom.window.document.body
   * getCellElement("r1", "cost")(body)?.textContent // => "Editable"
   * ```
   */
  (rowId: string, columnId: string): (container: HTMLElement) => HTMLDivElement | null
  /**
   * Data-first. Looking up a row whose identifier contains a quotation mark.
   *
   * **Example** (Looking up a row whose identifier contains a quotation mark)
   *
   * ```ts
   * import { JSDOM } from "jsdom"
   * import { onTestFinished } from "vitest"
   * import { getCellElement } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * const dom = new JSDOM('<div data-slot="data-grid-cell" data-column-id="sku">Steel</div>')
   * onTestFinished(() => dom.window.close())
   * const body = dom.window.document.body
   * const rowId = 'Lot "B"'
   * body.firstElementChild?.setAttribute("data-row-id", rowId)
   * getCellElement(body, rowId, "sku")?.textContent // => "Steel"
   * getCellElement(body, rowId, "price") // => null
   * ```
   */
  (container: HTMLElement, rowId: string, columnId: string): HTMLDivElement | null
} = dual(3, (container: HTMLElement, rowId: string, columnId: string): HTMLDivElement | null =>
  container.querySelector<HTMLDivElement>(
    `[data-slot="data-grid-cell"]:not([data-preview])[data-row-id="${escapeAttributeValue(rowId)}"][data-column-id="${escapeAttributeValue(columnId)}"]`
  )
)

/**
 * Find the interactive child of a utility cell, falling back to the cell itself.
 *
 * @category getters
 */
export function getCellFocusTarget(cellElement: HTMLElement): HTMLElement {
  if (cellElement.dataset.utility === undefined) return cellElement
  return cellElement.querySelector<HTMLElement>('button, a[href], [role="checkbox"]') ?? cellElement
}

/**
 * Recognize an event target inside a grid editor or floating menu.
 *
 * @category predicates
 */
export function getIsInPopover(element: unknown): boolean {
  if (!(element instanceof Element)) return false

  return (
    element.closest("[data-grid-cell-editor]") !== null ||
    element.closest("[data-grid-popover]") !== null ||
    element.closest("[data-slot='menu-content']") !== null ||
    element.closest("[data-slot='popover-content']") !== null ||
    element.closest("[data-slot='select-content']") !== null
  )
}

/**
 * Tell whether a target handles text input itself.
 *
 * @category predicates
 */
export function getIsEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false

  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

/**
 * Determine whether pointer coordinates fall within the element’s scrollbar.
 *
 * @category predicates
 */
export const getIsPointOnScrollbar: {
  /**
   * Data-last. Reusing pointer coordinates before the grid mounts.
   *
   * **Example** (Reusing pointer coordinates before the grid mounts)
   *
   * ```ts
   * import { getIsPointOnScrollbar } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * const atPointer = getIsPointOnScrollbar(12, 20)
   * atPointer(null) // => false
   * ```
   */
  (clientX: number, clientY: number): (container: HTMLElement | null) => boolean
  /**
   * Data-first. Ignoring an unmounted grid during a pointer event.
   *
   * **Example** (Ignoring an unmounted grid during a pointer event)
   *
   * ```ts
   * import { getIsPointOnScrollbar } from "@inventory/ui/components/data-grid/data-grid-utils"
   *
   * getIsPointOnScrollbar(null, 4, 10) // => false
   * ```
   */
  (container: HTMLElement | null, clientX: number, clientY: number): boolean
} = dual(3, (container: HTMLElement | null, clientX: number, clientY: number): boolean => {
  if (container === null) return false

  const rect = container.getBoundingClientRect()
  const isRtl = getComputedStyle(container).direction === "rtl"

  if (container.scrollHeight > container.clientHeight) {
    const edgeDistance = isRtl ? clientX - rect.left : rect.right - clientX
    if (Num.between(edgeDistance, { minimum: 0, maximum: SCROLLBAR_HITBOX_SIZE })) return true
  }

  if (container.scrollWidth > container.clientWidth) {
    const edgeDistance = rect.bottom - clientY
    if (Num.between(edgeDistance, { minimum: 0, maximum: SCROLLBAR_HITBOX_SIZE })) return true
  }

  return false
})

/**
 * Check whether a mouse event hit the scrollbar of its current target.
 *
 * @category predicates
 */
export function getIsEventOnScrollbar(event: React.MouseEvent<HTMLElement>): boolean {
  return getIsPointOnScrollbar(
    event.currentTarget.closest<HTMLElement>('[data-slot="data-grid"]'),
    event.clientX,
    event.clientY
  )
}

// Local change: upstream's exported `insertTextAtSelection(element, text)` stood here. It typed the key that opened the
// long-text editor, first with the deprecated `document.execCommand`; the browser types that key now (`typesInPlace`
// in data-grid-cell.tsx), so it is removed.

// Local change: selects the whole text and leaves the typing to the browser. Upstream's `replaceEditableText(element,
// text)` typed it here, and its exported `execInsertText(text)`, which called the deprecated `document.execCommand`,
// stood further down (marked there): both are removed.
/**
 * Select the editable contents so that the next typed text replaces them.
 *
 * @category programs
 */
export function selectEditableText(element: HTMLElement) {
  element.focus()
  const selection = window.getSelection()
  const range = document.createRange()
  range.selectNodeContents(element)
  selection?.removeAllRanges()
  selection?.addRange(range)
}

/**
 * Place the insertion point at the end of the editable contents.
 *
 * @category programs
 */
export function moveCaretToEnd(element: HTMLElement) {
  const selection = window.getSelection()
  const range = document.createRange()
  range.selectNodeContents(element)
  range.collapse(false)
  selection?.removeAllRanges()
  selection?.addRange(range)
  element.scrollLeft = getComputedStyle(element).direction === "rtl" ? -element.scrollWidth : element.scrollWidth
}

/**
 * Trim a URL, reject disallowed protocols and supply HTTP when the scheme is missing.
 *
 * @category converting
 */
export function getUrlHref(urlString: string): string {
  const trimmed = Str.trim(urlString)
  if (Str.isEmpty(trimmed) || UNSAFE_PROTOCOL_REGEX.test(trimmed)) return ""

  if (Str.startsWith("http://")(trimmed) || Str.startsWith("https://")(trimmed)) {
    return trimmed
  }

  return `http://${trimmed}`
}

function readLocalCalendar(value: unknown): O.Option<DateTime.Utc> {
  if (value instanceof Date) return S.decodeOption(S.DateTimeUtcFromDate)(value)
  if (!P.isString(value)) return O.none()
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T)/.exec(value)
  if (match === null) return O.none()
  const [year, month, day] = A.map(A.drop(match, 1), Number)
  // The calendar inherited its lower bound from the native constructor's treatment of years below 100.
  if (year === undefined || year < 100 || month === undefined || month === 0 || day === undefined || day === 0) {
    return O.none()
  }
  return O.filter(readBrowserDateText(`${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}T00:00:00`), (at) =>
    DateTime.withDateUtc(
      at,
      (date) => date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    )
  )
}

/**
 * The native date-picker value for a valid day in the browser's local calendar.
 *
 * @category converting
 */
export function parseLocalDate(value: unknown): Date | null {
  return readLocalCalendar(value).pipe(O.map(DateTime.toDateUtc), O.getOrNull)
}

/**
 * Write the local calendar date as year, month and day with zero-padded month and day.
 *
 * @category formatting
 */
export function formatDateToString(date: Date): string {
  return isoDayOf(date)
}

const pad: {
  (length: number): (value: number) => string
  (value: number, length: number): string
} = dual(2, (value: number, length: number): string => Str.padStart(length, "0")(String(value)))

/**
 * Show a calendar date in the reader’s locale, preserving unrecognized input text.
 *
 * @category formatting
 */
export function formatDateForDisplay(dateStr: unknown): string {
  return O.match(readLocalCalendar(dateStr), {
    onNone: () => (P.isString(dateStr) ? dateStr : ""),
    onSome: DateTime.withDateUtc((date) => date.toLocaleDateString())
  })
}

/**
 * Show a byte count in B, KB, MB or GB, using powers of 1024.
 *
 * @category formatting
 */
export function formatFileSize(bytes: number): string {
  if (bytes <= 0 || !Number.isFinite(bytes)) return "0 B"
  const k = 1024
  const sizes = ["B", "KB", "MB", "GB"]
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)))
  return `${Number.parseFloat((bytes / k ** i).toFixed(1))} ${sizes[i]}`
}

/**
 * Choose an icon for a file’s media type.
 *
 * @category getters
 */
export function getFileIcon(type: string): React.ComponentType<React.SVGProps<SVGSVGElement>> {
  const startsWith = (prefix: string) => Str.startsWith(prefix)(type)
  const includes = (part: string) => Str.includes(part)(type)
  if (startsWith("image/")) return FileImage
  if (startsWith("video/")) return FileVideo
  if (startsWith("audio/")) return FileAudio
  if (includes("pdf")) return FileText
  if (includes("zip") || includes("rar")) return FileArchive
  if (includes("word") || includes("document") || includes("doc")) {
    return FileText
  }
  if (includes("sheet") || includes("excel") || includes("xls")) {
    return FileSpreadsheet
  }
  if (includes("presentation") || includes("powerpoint") || includes("ppt")) {
    return Presentation
  }
  return File
}

function escapeAttributeValue(value: string) {
  return Str.replace(/["\\]/g, "\\$&")(value)
}

// Local change: upstream's `dispatchInsertTextInput(element, text)` stood here, which told React of text its fallbacks
// had put in. Nothing puts text in now (the browser types it), so it is removed.

// Local change: upstream's exported `execInsertText(text)` stood here, the call of the deprecated
// `document.execCommand("insertText", false, text)`. It is removed.

const objectUrlsByStore = new WeakMap<object, MutableHashSet.MutableHashSet<string>>()

/**
 * Create a browser object URL for a file and record it against the table’s store.
 *
 * @category programs
 */
export const createFileObjectUrl: {
  /**
   * Data-last. Reading a selected file through its object URL.
   *
   * **Example** (Reading a selected file through its object URL)
   *
   * ```ts
   * import { resolveObjectURL } from "node:buffer"
   * import { createFileObjectUrl } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   * import { onTestFinished } from "vitest"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [], columns: [] })
   * const file = new File(["SKU"], "columns.csv")
   * const url = createFileObjectUrl(file)(table)
   * onTestFinished(() => URL.revokeObjectURL(url))
   * const blob = resolveObjectURL(url)
   * await blob?.text() // => "SKU"
   * ```
   */
  (file: File): <TData extends RowData>(table: Table<DataGridFeatures, TData>) => string
  /**
   * Data-first. Issuing separate URLs for the same file.
   *
   * **Example** (Issuing separate URLs for the same file)
   *
   * ```ts
   * import { createFileObjectUrl } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   * import { onTestFinished } from "vitest"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [], columns: [] })
   * const file = new File(["SKU"], "columns.csv")
   * const first = createFileObjectUrl(table, file)
   * onTestFinished(() => URL.revokeObjectURL(first))
   * const second = createFileObjectUrl(table, file)
   * onTestFinished(() => URL.revokeObjectURL(second))
   * first === second // => false
   * ```
   */
  <TData extends RowData>(table: Table<DataGridFeatures, TData>, file: File): string
} = dual(2, <TData extends RowData>(table: Table<DataGridFeatures, TData>, file: File): string => {
  const url = URL.createObjectURL(file)
  let urls = objectUrlsByStore.get(table.store)
  if (urls === undefined) {
    urls = MutableHashSet.empty()
    objectUrlsByStore.set(table.store, urls)
  }
  MutableHashSet.add(urls, url)
  return url
})

type RevokeFileObjectUrlsOptions = { readonly data?: ReadonlyArray<RowData> | undefined }

/**
 * Release the table’s tracked object URLs except those still referenced by the supplied rows.
 *
 * @category programs
 */
export const revokeFileObjectUrls: {
  /**
   * Data-last. Keeping the object URL still referenced by a row.
   *
   * **Example** (Keeping the object URL still referenced by a row)
   *
   * ```ts
   * import { resolveObjectURL } from "node:buffer"
   * import { revokeFileObjectUrls } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   * import { createFileObjectUrl } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { onTestFinished } from "vitest"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [], columns: [] })
   * const file = new File(["SKU"], "columns.csv")
   * const url = createFileObjectUrl(table, file)
   * onTestFinished(() => URL.revokeObjectURL(url))
   * revokeFileObjectUrls({ data: [{ attachments: [{ url }] }] })(table)
   * const blob = resolveObjectURL(url)
   * await blob?.text() // => "SKU"
   * ```
   */
  (options: RevokeFileObjectUrlsOptions): <TData extends RowData>(table: Table<DataGridFeatures, TData>) => void
  /**
   * Data-first. Releasing an object URL after the row is gone.
   *
   * **Example** (Releasing an object URL after the row is gone)
   *
   * ```ts
   * import { resolveObjectURL } from "node:buffer"
   * import { revokeFileObjectUrls } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   * import { createFileObjectUrl } from "@inventory/ui/components/data-grid/data-grid-utils"
   * import { onTestFinished } from "vitest"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [], columns: [] })
   * const file = new File(["SKU"], "columns.csv")
   * const url = createFileObjectUrl(table, file)
   * onTestFinished(() => URL.revokeObjectURL(url))
   * revokeFileObjectUrls(table, {})
   * resolveObjectURL(url) === undefined // => true
   * ```
   */
  <TData extends RowData>(table: Table<DataGridFeatures, TData>, options: RevokeFileObjectUrlsOptions): void
} = dual(
  2,
  <TData extends RowData>(table: Table<DataGridFeatures, TData>, { data = [] }: RevokeFileObjectUrlsOptions): void => {
    const urls = objectUrlsByStore.get(table.store)
    if (urls === undefined) return
    objectUrlsByStore.delete(table.store)

    const keptUrls = MutableHashSet.empty<string>()
    for (const row of data) {
      if (!P.isObjectOrArray(row)) continue
      for (const value of A.isArray(row) ? row : R.values(row)) {
        if (!A.isArray(value)) continue
        for (const file of value) {
          const url = (file as { url?: unknown } | null)?.url
          if (typeof url === "string" && MutableHashSet.has(urls, url)) MutableHashSet.add(keptUrls, url)
        }
      }
    }
    for (const url of urls) {
      if (!MutableHashSet.has(keptUrls, url)) URL.revokeObjectURL(url)
    }
  }
)

const getSizeVar: {
  (prefix: string): (id: string) => string
  (id: string, prefix: string): string
} = dual(
  2,
  (id: string, prefix: string): string => `calc(var(--${prefix}-${Str.replace(/[^\w-]/g, "\\$&")(id)}-size) * 1px)`
)
