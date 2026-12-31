/**
 * A staged file put together from rows that are decoded already, without building them again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { StagedTable, maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"

import { $I } from "../../internal/identity.ts"

/** The type is the proof that each row was checked: only `StagedRow`'s own decoding or `make` gives one. */
const isDecodedRows = (input: unknown): input is ReadonlyArray<StagedRow> => A.isArray(input)

/**
 * A `StagedTable` made from rows the store's read or the upload's pieces have just decoded.
 *
 * **When to use**
 *
 * Use where a whole file's rows are in hand as `StagedRow` values and are put under their head. Use `StagedTable.make`
 * for rows written by hand.
 *
 * **Details**
 *
 * The name, the kind, the sheet, the heading row, the columns, the notes and the number of rows are checked as
 * `StagedTable` checks them. The rows are kept as they are: each was checked, with its cells, when it was decoded.
 *
 * **Gotchas**
 *
 * `StagedTable.make` builds every row and cell again, also with its checks turned off. For 3,000 rows of 145 cells
 * that is a second copy of about 29 MB, held for as long as the decoded rows are.
 *
 * **Example** (Keep the decoded rows)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { DecodedTable } from "@inventory/catalog-domain/Staging/values/DecodedTable.value"
 *
 * const row = StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "SHH-9574", shown: O.none() })] })
 * const table = DecodedTable.make({
 *   fileName: "items.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1,
 *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })],
 *   rows: [row],
 *   notes: []
 * })
 *
 * table.rows[0] === row // => true
 * ```
 *
 * @see {@link StagedTable} for the schema that checks the rows too
 * @category models
 */
export class DecodedTable extends S.Opaque<StagedTable, { readonly brand: unique symbol }>()(
  S.Struct({
    ...StagedTable.fields,
    rows: S.declare(isDecodedRows)
      .check(S.isMaxLength(maxStagedRows))
      .annotateKey({ description: `The data rows as they were decoded, in file order: at most ${maxStagedRows}` })
  }).pipe(
    $I.annotate("DecodedTable", {
      description:
        "A staged file made from rows that are decoded already, which it keeps instead of building them again"
    })
  )
) {}

export declare namespace DecodedTable {
  /**
   * `DecodedTable` on the wire: a `StagedTable`'s, but for the rows, which are never decoded or encoded through it.
   *
   * @see {@link DecodedTable} for the schema that keeps the rows
   * @category models
   */
  export interface Encoded extends Omit<StagedTable.Encoded, "rows"> {
    readonly rows: ReadonlyArray<StagedRow>
  }
}
