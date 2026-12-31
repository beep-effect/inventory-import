/**
 * A staged file put together from rows that are decoded already, without building them again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"

import { $I } from "../../internal/identity.ts"

/** The type is the proof that each row was checked: only `StagedRow`'s own decoding or `make` gives one. */
const isDecodedRows = (input: unknown): input is ReadonlyArray<StagedRow> => A.isArray(input)

const KeptRows = S.declare(isDecodedRows, {
  expected: "rows that are decoded already",
  toCodecArbitrary: () =>
    S.link<ReadonlyArray<StagedRow>>()(StagedTable.fields.rows, SchemaTransformation.passthrough())
})

// The number of rows a file may have is `StagedTable`'s own check, so the two never differ.
const BoundedRows = O.match(O.fromUndefinedOr(StagedTable.fields.rows.ast.checks), {
  onNone: () => KeptRows,
  onSome: (checks) => KeptRows.check(...checks)
})

/**
 * A staged file made from rows that are decoded already, which it keeps instead of building them again.
 *
 * **When to use**
 *
 * Use where the store's read or the upload's pieces have just decoded a whole file's rows as `StagedRow` values. Use
 * `StagedTable.make` for rows written by hand.
 *
 * **Details**
 *
 * What it makes is a `StagedTable`, so it goes wherever one is asked for. The name, the kind, the sheet, the heading
 * row, the columns, the notes and the number of rows are checked as `StagedTable` checks them. The rows are kept as
 * they are: each was checked, with its cells, when it was decoded.
 *
 * **Gotchas**
 *
 * It is for `make`, never for decoding: its `rows` accept any array, so raw rows would pass through it unchecked.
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
 * @see {@link DecodedTable.Encoded} for the head's fields and the decoded `rows` a caller supplies
 * @category models
 */
export class DecodedTable extends S.Opaque<StagedTable, { readonly brand: unique symbol }>()(
  S.Struct({
    ...StagedTable.fields,
    rows: BoundedRows.annotateKey({ description: "The data rows as they were decoded, in file order" })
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
