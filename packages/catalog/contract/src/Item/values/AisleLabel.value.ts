/**
 * AN ITEM'S AISLE LABEL. Where on the floor the item is kept, written as the shelf says it ("A-12", "Aisle 4, bay 2").
 * Plain text a person gives an item in its editor; an item stored before the field existed, or saved with the box
 * empty, has none. The one thing not to break: a label is kept as typed, only the spaces round it trimmed, and an
 * empty box is no label, never an empty one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../../internal/identity.ts"

/**
 * Where on the floor the item is kept, as plain text; spaces round it are trimmed.
 *
 * @category models
 */
export const AisleLabel = S.String.pipe(
  S.decodeTo(S.NonEmptyString.check(S.isTrimmed()), SchemaTransformation.trim()),
  $I.annotate("AisleLabel", {
    description: "Where on the floor the item is kept, as plain text; spaces round it are trimmed."
  })
)
export type AisleLabel = typeof AisleLabel.Type
export declare namespace AisleLabel {
  /**
   * An aisle label as the wire and the database hold it: its text.
   *
   * @category models
   */
  export type Encoded = string
}
