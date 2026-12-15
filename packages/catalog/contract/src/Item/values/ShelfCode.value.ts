/**
 * A code identifying the shelf where an item is kept.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The longest shelf code an item may have, in characters.
 * @category constants
 */
export const maxShelfCodeLength = 64

/**
 * The text of a shelf code, with space around it removed.
 * @category models
 */
export const ShelfCode = S.String.check(S.isMinLength(1), S.isMaxLength(maxShelfCodeLength), S.isTrimmed()).pipe(
  $I.annotate("ShelfCode", { description: "The shelf code, from 1 to 64 characters", examples: ["B-04"] })
)

export type ShelfCode = typeof ShelfCode.Type
export declare namespace ShelfCode {
  /**
   * The shelf code on the wire.
   * @category models
   */
  export type Encoded = string
}
