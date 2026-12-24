/**
 * `ReadyRow`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { $I } from "../../internal/identity.ts"
import { Cells } from "./Cells.value.ts"
import { ImportChange } from "./ImportChange.value.ts"

/**
 * A row to import
 *
 * **Details**
 *
 * A row to import: its values as they stand, and every value that differs from the file.
 *
 * @see {@link ReadyRow.Encoded} for fields such as `id` and `line`
 * @category models
 */
export class ReadyRow extends S.Opaque<ReadyRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: RowKey.pipe(S.annotateKey({ description: "The row's id" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line in the file" })),
    cells: Cells.pipe(S.annotateKey({ description: "The values to import, by column id" })),
    changes: S.Array(ImportChange).pipe(S.annotateKey({ description: "Each value that differs from the file" })),
    kept: S.Boolean.pipe(
      S.annotateKey({ description: "True when the person kept this row over another with the same key." })
    )
  }).pipe($I.annotate("ReadyRow", { description: "A row to import" }))
) {}
export declare namespace ReadyRow {
  /**
   * `ReadyRow` as it is encoded.
   *
   * @see {@link ReadyRow} for the schema that checks fields such as `id` and `line`
   * @category models
   */
  export interface Encoded {
    readonly id: RowKey.Encoded
    readonly line: number
    readonly cells: { readonly [column: string]: string }
    readonly changes: ReadonlyArray<ImportChange.Encoded>
    readonly kept: boolean
  }
}
