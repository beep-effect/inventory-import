/**
 * Synthetic inventory files of a wanted row count or size. The same input always gives the same bytes, and every row
 * reads as an item, so a run measures the reading and not the repair of a messy file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as Xlsx from "@beep/xlsx/Xlsx"
import { XlsxCell, XlsxText } from "@beep/xlsx/XlsxCell"
import type { XlsxStringifyError } from "@beep/xlsx/XlsxError"
import { XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
import { XlsxRow, XlsxSheetInfo, XlsxWorksheet } from "@beep/xlsx/XlsxWorkbook"

import { maxFileBytes } from "@inventory/catalog-domain/Reading/Spreadsheet.rules"

import type { MeasuredKind } from "./OfflineMeasure.schema.ts"

const headings = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand", "reorder_point", "is_active"]

/**
 * The column a measured edit types in, from 0.
 *
 * @category constants
 */
export const quantityColumn = 5

/**
 * A valid SKU for each number below 175 million, no two alike.
 *
 * @category converting
 */
export const skuOf = (index: number): string => {
  const letter = (place: number) => String.fromCharCode(65 + (Math.floor(index / 10_000 / place) % 26))
  return `${letter(676)}${letter(26)}${letter(1)}-${Str.padStart(`${index % 10_000}`, 4, "0")}`
}

// Letters that do not repeat, so a workbook cannot shrink a long cell to nothing.
const letters = (input: { readonly seed: number; readonly length: number }): string => {
  let state = input.seed + 1
  let text = ""
  for (let at = 0; at < input.length; at++) {
    state = (state * 48_271) % 2_147_483_647
    text += String.fromCharCode(97 + (state % 26))
  }
  return text
}

/** The columns every file has. */
export const plainColumns = headings.length

// `makeBy` gives one element at least.
const upTo = <T>({ count, make }: { readonly count: number; readonly make: (index: number) => T }): ReadonlyArray<T> =>
  count < 1 ? [] : A.makeBy(count, make)

/** Four digits, not the same in the cells beside or below. */
const shortValue = ({ column, index }: { readonly index: number; readonly column: number }) =>
  `${1000 + ((index * 7 + column * 131) % 9000)}`

const rowOf =
  ({ columns, extra, filled }: Omit<Shape, "rows">) =>
  (index: number): ReadonlyArray<string> => {
    const cells = [
      skuOf(index),
      `Oak Foam Insert ${index}`,
      "packaging",
      "EA",
      `${(index % 900) + 1}.25`,
      `${index % 5000}`,
      `${index % 400}`,
      "true"
    ]
    const long = extra === 0 ? cells : A.append(cells, letters({ seed: index, length: extra }))
    return A.appendAll(
      long,
      upTo({ count: columns - plainColumns, make: (column) => (filled ? shortValue({ index, column }) : "") })
    )
  }

interface Shape {
  readonly rows: number
  /** Letters in each row's description. None: the file has no such column. */
  readonly extra: number
  /** How many columns there are without the description. Those past the first eight are spare. */
  readonly columns: number
  /** Whether the spare columns hold a value in every row. */
  readonly filled: boolean
}

const recordsOf = ({ columns, extra, filled, rows }: Shape): ReadonlyArray<ReadonlyArray<string>> => [
  A.appendAll(
    extra === 0 ? headings : A.append(headings, "description"),
    upTo({ count: columns - plainColumns, make: (index) => `spare_${index + 1}` })
  ),
  ...upTo({ count: rows, make: rowOf({ columns, extra, filled }) })
]

const csv = (shape: Shape): Uint8Array =>
  new TextEncoder().encode(
    A.join(
      A.map(recordsOf(shape), (cells) => A.join(cells, ",") + "\n"),
      ""
    )
  )

/**
 * The rows of a sample repeated until there are so many, each with a SKU of its own in the first column. Its fifteen
 * columns are filled as a person's are, where a synthetic row has eight short ones.
 *
 * @category constructors
 */
export const repeatedSample = (input: { readonly sample: string; readonly rows: number }): string => {
  const [heading, lines] = A.splitAt(A.filter(Str.split(input.sample, /\r?\n/), Str.isNonEmpty), 1)
  const make = (index: number) =>
    O.match(A.get(lines, index % lines.length), {
      onNone: () => "",
      onSome: Str.replace(/^[^,]*/, skuOf(index))
    })
  const written = upTo({ count: input.rows, make })
  return `${A.join([...heading, ...written], "\n")}\n`
}

/**
 * A sheet of a workbook, each cell written as text. The first record holds the headings.
 *
 * @category constructors
 */
export const textSheet = (input: {
  readonly name: string
  readonly records: ReadonlyArray<ReadonlyArray<string>>
}): XlsxWorksheet =>
  XlsxWorksheet.make({
    info: XlsxSheetInfo.make({ name: input.name }),
    rows: A.map(input.records, (cells, index) =>
      XlsxRow.make({
        number: index + 1,
        cells: A.map(cells, (text, column) => XlsxCell.make({ column, value: XlsxText.make({ text }) }))
      })
    )
  })

const workbook = (shape: Shape): Effect.Effect<Uint8Array, XlsxStringifyError> => {
  const sheet = textSheet({ name: "Stock", records: recordsOf(shape) })
  return Xlsx.stringify({ sheets: [sheet], dateSystem: "Date1900" }, XlsxCodecOptions.default.write)
}

/**
 * What to write: so many rows, either short or as long as the reader's limit for the kind allows.
 *
 * @category models
 */
export interface Wanted {
  readonly kind: MeasuredKind
  readonly rows: number
  readonly full: boolean
  /** How many columns the file has, eight at least. The further ones are spare. */
  readonly columns: O.Option<number>
  /** Whether the spare columns hold a short value in every row. Otherwise they are empty. */
  readonly filled: boolean
}

/**
 * The file's bytes. A full one is made just under the reader's own limit by giving every row a longer description.
 *
 * **Details**
 *
 * A workbook is compressed, so its size for a length is found by trying: each try is corrected by how far it was off.
 *
 * @category constructors
 */
export const syntheticFile = Effect.fn("OfflineMeasure.syntheticFile")(function* ({
  columns: wanted,
  filled,
  full,
  kind,
  rows
}: Wanted): Effect.fn.Return<Uint8Array, XlsxStringifyError> {
  const isCsv = kind === "Csv"
  const columns = O.getOrElse(wanted, () => plainColumns)
  const write = (extra: number) =>
    isCsv ? Effect.succeed(csv({ rows, extra, columns, filled })) : workbook({ rows, extra, columns, filled })
  if (!full) return yield* write(0)
  const limit = isCsv ? maxFileBytes.csv : maxFileBytes.xlsx
  const aim = Math.floor(limit * 0.995)
  const bare = yield* write(0)
  let extra = Num.max(1, Math.floor((aim - bare.length) / rows))
  let bytes = yield* write(extra)
  for (let tries = 0; tries < 8 && !Num.between({ minimum: limit * 0.99, maximum: limit - 1 })(bytes.length); tries++) {
    const each = (bytes.length - bare.length) / extra
    extra = Num.max(1, Math.floor((aim - bare.length) / each))
    bytes = yield* write(extra)
  }
  return bytes
})
