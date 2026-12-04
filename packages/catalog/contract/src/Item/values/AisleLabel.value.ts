/**
 * Where an item stands in the store: a short plain-text label such as "A3-12", written by hand in the item editor. The
 * one thing not to break: an item without one, whether stored before the label existed or saved with its box empty,
 * reads as none, never as an empty label.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The longest aisle label an item may be given, in characters.
 *
 * @category constants
 */
export const maxAisleLabelLength = 60

/**
 * Where the item stands in the store, as plain text of 1 to 60 characters
 *
 * **Details**
 *
 * Trimmed and not empty, so a label is never only spaces. An item without one holds none, not an empty label.
 *
 * @category models
 */
export const AisleLabel = S.NonEmptyString.check(S.isMaxLength(maxAisleLabelLength), S.isTrimmed()).pipe(
  $I.annotate("AisleLabel", {
    description: "Where the item stands in the store, as plain text of 1 to 60 characters",
    examples: ["A3-12"]
  })
)
export type AisleLabel = typeof AisleLabel.Type
export declare namespace AisleLabel {
  /**
   * The aisle label as text.
   *
   * @category models
   */
  export type Encoded = string
}
