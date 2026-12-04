/**
 * Where an item stands in the stockroom, as plain text on the shelf's sign ("A-12", "Back wall, bay 3"). The one
 * thing not to break: it is optional, so an item stored before the field existed, or saved with the box left empty,
 * has none and still reads.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The longest aisle label an item may have, in characters.
 *
 * @category constants
 */
export const maxAisleLabelLength = 40

/**
 * Where the item stands in the stockroom, as plain text, 1 to 40 characters
 *
 * @category models
 */
export const AisleLabel = S.String.check(
  S.isMinLength(1),
  S.isMaxLength(maxAisleLabelLength),
  // A label of only spaces is no label.
  S.isPattern(/\S/, { expected: "an aisle label with at least one character that is not a space" })
).pipe(
  $I.annotate("AisleLabel", {
    description: "Where the item stands in the stockroom, as plain text, 1 to 40 characters",
    examples: ["A-12"]
  })
)
export type AisleLabel = typeof AisleLabel.Type
export declare namespace AisleLabel {
  /**
   * An aisle label on the wire and in a stored row: the same text.
   *
   * @category models
   */
  export type Encoded = string
}
