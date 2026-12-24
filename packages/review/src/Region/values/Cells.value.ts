/**
 * `Cells`, as `ReviewRegion.schema.ts` first wrote it privately: exported now that several
 * shapes, each in its own file, read it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ColumnKey } from "../../Draft/values/ColumnKey.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The file's text by column id.
 *
 * @see {@link Cells.Encoded} for cell text indexed by key
 * @category models
 */
export const Cells = S.Record(ColumnKey, S.String).pipe(
  $I.annotate("Cells", { description: "The file's text by column id." })
)

export type Cells = typeof Cells.Type
export declare namespace Cells {
  /**
   * `Cells` as it is encoded.
   *
   * @see {@link Cells} for the schema that checks cell text indexed by key
   * @category models
   */
  export type Encoded = { readonly [x: string]: string }
}
