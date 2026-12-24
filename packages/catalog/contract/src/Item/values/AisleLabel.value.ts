/**
 * An item's aisle label: where on the floor it is kept, as plain text a person types ("A3", "Aisle 12, bay 4"). The
 * one thing not to break: a label is never empty and never starts or ends with a space, so an item with no label holds
 * none rather than "".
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
export const maxAisleLabelLength = 64

/**
 * Where on the floor the item is kept, as plain text of 1 to 64 characters
 *
 * **Details**
 *
 * An aisle label: plain text of 1 to `maxAisleLabelLength` characters, with no space at either end.
 *
 * @see {@link AisleLabel.Encoded} for the aisle label supplied as a string
 * @category models
 */
export const AisleLabel = S.String.check(S.isMinLength(1), S.isMaxLength(maxAisleLabelLength), S.isTrimmed()).pipe(
  $I.annotate("AisleLabel", {
    description: "Where on the floor the item is kept, as plain text of 1 to 64 characters",
    examples: ["A3"]
  })
)
export type AisleLabel = typeof AisleLabel.Type
export declare namespace AisleLabel {
  /**
   * The encoded value of `AisleLabel`, written out.
   *
   * @see {@link AisleLabel} for the schema that checks the aisle label supplied as a string
   * @category models
   */
  export type Encoded = string
}
