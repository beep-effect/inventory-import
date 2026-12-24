/**
 * The canonical decoded side of every CSV codec: records of cells, each cell exactly as written.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { MAX_TEXT_UNITS } from "./CsvPosition.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The most cells one record may have; it bounds generation and sits above every configurable limit.
 *
 * @category constants
 */
export const MAX_FIELDS = 1_000_000

/**
 * One cell's text, as written, never coerced
 *
 * **Details**
 *
 * One cell's text as written in the file, never coerced: what "12" or "03/04/2026" means is the reader's business.
 *
 * @see {@link CsvCell.Encoded} for the csv cell supplied as a string
 * @category models
 */
export const CsvCell = S.String.check(S.isMaxLength(MAX_TEXT_UNITS)).pipe(
  $I.annotate("CsvCell", { description: "One cell's text, as written, never coerced" })
)

export type CsvCell = typeof CsvCell.Type

export declare namespace CsvCell {
  /**
   * `CsvCell` on the wire.
   *
   * @see {@link CsvCell} for the schema that checks the csv cell supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whether a cell must be quoted to read back unchanged: it holds the delimiter, a quote, a carriage return or a line
 * feed, or starts with a byte-order mark (which a reader strips at the start of a file).
 *
 * @category predicates
 */
export const needsQuotes: {
  /**
   * Data-last. Checking cells for a semicolon delimiter.
   *
   * **Example** (Checking cells for a semicolon delimiter)
   *
   * ```ts
   * import { needsQuotes } from "@beep/csv/CsvTable"
   *
   * needsQuotes(";")("Part;Bolt") // => true
   * ```
   */
  (delimiter: string): (cell: CsvCell) => boolean
  /**
   * Data-first. Cells that need quotes.
   *
   * **Example** (Cells that need quotes)
   *
   * ```ts
   * import { needsQuotes } from "@beep/csv/CsvTable"
   *
   * needsQuotes("Bracket, 40 mm", ",") // => true
   * needsQuotes("Bolt", ",") // => false
   * ```
   */
  (cell: CsvCell, delimiter: string): boolean
} = dual(
  2,
  (cell: CsvCell, delimiter: string): boolean =>
    Str.includes(delimiter)(cell) ||
    Str.includes('"')(cell) ||
    Str.includes("\r")(cell) ||
    Str.includes("\n")(cell) ||
    Str.startsWith("\uFEFF")(cell)
)

/**
 * One record's cells; a blank line is one empty cell
 *
 * **Details**
 *
 * One record's cells, never empty: a blank line reads as one empty cell.
 *
 * @see {@link CsvRecord.Encoded} for a nonempty sequence of CSV cells
 * @category models
 */
export const CsvRecord = S.NonEmptyArray(CsvCell.annotateKey({ description: "One cell" }))
  .check(S.isMaxLength(MAX_FIELDS))
  .pipe($I.annotate("CsvRecord", { description: "One record's cells; a blank line is one empty cell" }))

export type CsvRecord = typeof CsvRecord.Type

export declare namespace CsvRecord {
  /**
   * `CsvRecord` on the wire.
   *
   * @see {@link CsvRecord} for the schema that checks a nonempty sequence of CSV cells
   * @category models
   */
  export type Encoded = A.NonEmptyReadonlyArray<CsvCell.Encoded>
}

/**
 * Whether a record is a blank line's: exactly one empty cell.
 *
 * @category predicates
 */
export const isBlankRecord = (record: CsvRecord): boolean => record.length === 1 && Str.isEmpty(record[0])

/**
 * One row keyed by the first record's headings
 *
 * **Details**
 *
 * One row of the header view: the first record's headings as keys, each mapped to that row's cell text, own
 * properties only (a heading named `__proto__` is data). The decoded side of `Csv.recordsFromString`.
 *
 * @see {@link CsvHeaderRow.Encoded} for the cell text indexed by column heading
 * @category models
 */
export const CsvHeaderRow = S.Record(S.String, S.String).pipe(
  $I.annotate("CsvHeaderRow", { description: "One row keyed by the first record's headings" })
)

export type CsvHeaderRow = typeof CsvHeaderRow.Type

export declare namespace CsvHeaderRow {
  /**
   * `CsvHeaderRow` on the wire.
   *
   * @see {@link CsvHeaderRow} for the schema that checks the cell text indexed by column heading
   * @category models
   */
  export type Encoded = { readonly [heading: string]: string }
}

/**
 * The canonical decoded side of every CSV codec
 *
 * **Details**
 *
 * The records of a CSV file in file order: the canonical decoded side of every codec.
 *
 * **Example** (A table and its width)
 *
 * ```ts
 * import { CsvTable } from "@beep/csv/CsvTable"
 * import * as O from "effect/Option"
 *
 * const table = CsvTable.make({ records: [["SKU", "Name"], ["BRK-040", "Bracket"]] })
 * O.getOrElse(CsvTable.width(table), () => 0) // => 2
 * ```
 *
 * @see {@link CsvTable.Encoded} for the `records` field
 * @category models
 */
export class CsvTable extends S.Opaque<CsvTable, { readonly brand: unique symbol }>()(
  S.Struct({
    records: S.Array(CsvRecord.annotateKey({ description: "One record" })).pipe(
      S.annotateKey({ description: "The records in file order" })
    )
  }).pipe($I.annotate("CsvTable", { description: "The canonical decoded side of every CSV codec" }))
) {
  /** Cells in the first record, when there is one. */
  static readonly width = (table: CsvTable): O.Option<number> => O.map(A.head(table.records), (record) => record.length)

  /** The 0-based indexes of the records whose width differs from the first record's. */
  static readonly ragged = (table: CsvTable): ReadonlyArray<number> =>
    O.match(CsvTable.width(table), {
      onNone: () => [],
      onSome: (width) =>
        A.filterMap(table.records, (record, index) =>
          record.length === width ? Result.failVoid : Result.succeed(index)
        )
    })
}

export declare namespace CsvTable {
  /**
   * `CsvTable` on the wire.
   *
   * @see {@link CsvTable} for the schema that checks the `records` field
   * @category models
   */
  export interface Encoded {
    readonly records: ReadonlyArray<CsvRecord.Encoded>
  }
}
