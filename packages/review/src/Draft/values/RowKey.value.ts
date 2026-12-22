/**
 * A row's id as the caller gives it. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A row's id as the screen gives it
 *
 * **Details**
 *
 * A row's id as the caller gives it ("row-56"). Plain bounded text, not a brand: the region keys its maps and its
 * props by the ids the screen hands it.
 *
 * `RowKey` as it is stored.
 *
 * @see {@link RowKey.Encoded} for the row key supplied as a string
 * @category models
 */
export const RowKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("RowKey", { description: "A row's id as the screen gives it", examples: ["row-56"] })
)

export type RowKey = typeof RowKey.Type
export declare namespace RowKey {
  /**
   * The encoded form accepted by the `RowKey` schema.
   *
   * @see {@link RowKey} for the schema that checks the row key supplied as a string
   * @category models
   */
  export type Encoded = string
}
