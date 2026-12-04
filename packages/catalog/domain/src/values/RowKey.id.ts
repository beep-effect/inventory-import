/**
 * A row's id as the review's commands take it: a row's instance is keyed by its import's id and this.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A row's id, as the model's commands take it
 *
 * **Details**
 *
 * A row's id as the model's commands take it: the text of the contract's `RowId` ("row-12"), under the same brand,
 * bounded and not matched against its pattern, for the reason `ImportKey` gives.
 *
 * @category models
 */
export const RowKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  S.brand("RowId"),
  $I.annotate("RowKey", { description: "A row's id, as the model's commands take it" })
)
export type RowKey = typeof RowKey.Type
export declare namespace RowKey {
  /**
   * The `RowKey` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}
