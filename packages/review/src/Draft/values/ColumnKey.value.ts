/**
 * A column's id as the caller gives it. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewDecision")

/**
 * A column's id as the caller gives it ("unitCost").
 *
 * @category schemas
 */
export const ColumnKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annoteSchema("ColumnKey", { description: "A column's id as the screen gives it", examples: ["unitCost"] })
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
  export type Encoded = string
}
