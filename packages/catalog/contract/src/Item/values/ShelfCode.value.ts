/**
 * An optional shelf identifier, kept as the text a person enters with its outer whitespace removed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The longest shelf code an item can hold, in characters.
 *
 * @category constants
 */
export const maxShelfCodeLength = 64

/**
 * The shelf identifier on the item
 *
 * **Details**
 *
 * A nonempty identifier of at most 64 characters with no surrounding whitespace.
 *
 * @category models
 */
export const ShelfCode = S.String.check(S.isMinLength(1), S.isMaxLength(maxShelfCodeLength), S.isTrimmed()).pipe(
  $I.annotate("ShelfCode", {
    description: "The shelf identifier on the item",
    examples: ["B-04-2"]
  })
)
export type ShelfCode = typeof ShelfCode.Type
export declare namespace ShelfCode {
  /**
   * The shelf identifier on the wire.
   *
   * @category models
   */
  export type Encoded = string
}
