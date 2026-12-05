/**
 * A column's id as the caller gives it. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A column's id as the screen gives it
 *
 * **Details**
 *
 * A column's id as the caller gives it ("unitCost").
 *
 * @category models
 */
export const ColumnKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("ColumnKey", { description: "A column's id as the screen gives it", examples: ["unitCost"] })
)

/**
 * The decoded value of `ColumnKey`.
 *
 * @category models
 */
export type ColumnKey = typeof ColumnKey.Type
/**
 * `ColumnKey` as it is stored.
 *
 * @category models
 */
export declare namespace ColumnKey {
  /**
   * The encoded form accepted by the `ColumnKey` schema.
   *
   * @category models
   */
  export type Encoded = string
}
