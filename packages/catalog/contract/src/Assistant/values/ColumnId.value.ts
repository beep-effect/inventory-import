/**
 * A column's id as a table names it, which every change the table assistant answers with names.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A column's id, exactly as the catalog names it
 *
 * **Details**
 *
 * A column's id as the table names it, for example "unit". Checked against the request's catalog before use.
 *
 * @see {@link ColumnId.Encoded} for the column id supplied as a string
 * @category models
 */
export const ColumnId = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("ColumnId", {
    description: "A column's id, exactly as the catalog names it"
  })
)
export type ColumnId = typeof ColumnId.Type
export declare namespace ColumnId {
  /**
   * The encoded value of `ColumnId`, written out.
   *
   * @see {@link ColumnId} for the schema that checks the column id supplied as a string
   * @category models
   */
  export type Encoded = string
}
