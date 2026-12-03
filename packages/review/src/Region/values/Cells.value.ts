/**
 * `Cells`, as `ReviewRegion.schema.ts` first wrote it privately: exported now that several
 * shapes, each in its own file, read it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ColumnKey } from "../../Draft/values/ColumnKey.value.ts"

/** The file's text by column id. */
export const Cells = S.Record(ColumnKey, S.String)

/** The decoded value of `Cells`. */
export type Cells = typeof Cells.Type
/** `Cells` as it is encoded. */
export declare namespace Cells {
  export type Encoded = { readonly [x: string]: string }
}
