/**
 * `ReadyRow`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { $ReviewId } from "../../internal/identity.ts"
import { Cells } from "./Cells.value.ts"
import { ImportChange } from "./ImportChange.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** A row to import: its values as they stand, and every value that differs from the file. */
export class ReadyRow extends S.Opaque<ReadyRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: RowKey.pipe(S.annotateKey({ description: "The row's id" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line in the file" })),
    cells: Cells.pipe(S.annotateKey({ description: "The values to import, by column id" })),
    changes: S.Array(ImportChange).pipe(S.annotateKey({ description: "Each value that differs from the file" })),
    kept: S.Boolean.pipe(
      S.annotateKey({ description: "True when the person kept this row over another with the same key." })
    )
  }).pipe($I.annoteSchema("ReadyRow", { description: "A row to import" }))
) {}
/** `ReadyRow` as it is encoded. */
export declare namespace ReadyRow {
  export interface Encoded {
    readonly id: RowKey.Encoded
    readonly line: number
    readonly cells: { readonly [column: string]: string }
    readonly changes: ReadonlyArray<ImportChange.Encoded>
    readonly kept: boolean
  }
}
