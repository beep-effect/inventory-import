/**
 * A row's id as the caller gives it. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewDecision")

/**
 * A row's id as the caller gives it ("row-56"). Plain bounded text, not a brand: the region keys its maps and its
 * props by the ids the screen hands it.
 *
 * @category schemas
 */
export const RowKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annoteSchema("RowKey", { description: "A row's id as the screen gives it", examples: ["row-56"] })
)

/**
 * The decoded value of `RowKey`.
 *
 * @category models
 */
export type RowKey = typeof RowKey.Type
/**
 * `RowKey` as it is stored.
 *
 * @category models
 */
export declare namespace RowKey {
  export type Encoded = string
}
