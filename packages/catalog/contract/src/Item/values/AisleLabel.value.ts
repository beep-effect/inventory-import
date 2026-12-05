/**
 * An item's aisle label: the short plain text a person gives to say where the item sits in the store ("A-12",
 * "Back wall, bay 3"). Optional: an item without one is as valid as before the label existed. The one thing not to
 * break: a label is never only spaces, and a box left empty or holding only spaces is no label, never an empty one.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"

/**
 * The longest aisle label an item may have, in characters, after the spaces round it are trimmed.
 *
 * @category constants
 */
export const maxAisleLabelLength = 40

/**
 * Where the item sits in the store, in the person's own words: 1 to 40 characters, trimmed
 *
 * **Details**
 *
 * Only an edit writes it; an import never does. An item stored before the label existed reads as having none.
 *
 * @category models
 */
export const AisleLabel = S.String.check(S.isMinLength(1), S.isMaxLength(maxAisleLabelLength), S.isTrimmed()).pipe(
  $I.annotate("AisleLabel", {
    description: "Where the item sits in the store, in the person's own words: 1 to 40 characters, trimmed",
    examples: ["A-12"]
  })
)
export type AisleLabel = typeof AisleLabel.Type
export declare namespace AisleLabel {
  /**
   * The aisle label as text, 1 to 40 characters with no spaces round it.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * An aisle label as an edit sends it: trimmed, and none when it is null, empty or only spaces
 *
 * **Details**
 *
 * What is left after trimming must be an `AisleLabel`, so a label longer than 40 characters is refused by name.
 *
 * @category models
 */
export const AisleLabelEntry = S.OptionFromNullOr(
  S.String.pipe(S.decodeTo(S.Trimmed, SchemaTransformation.trim()))
).pipe(
  S.decodeTo(
    S.Option(AisleLabel),
    SchemaTransformation.transform({
      decode: (typed: O.Option<string>): O.Option<string> => O.filter(typed, Str.isNonEmpty),
      encode: identity
    })
  ),
  $I.annotate("AisleLabelEntry", {
    description: "An aisle label as an edit sends it: trimmed, and none when it is null, empty or only spaces"
  })
)
export type AisleLabelEntry = typeof AisleLabelEntry.Type
export declare namespace AisleLabelEntry {
  /**
   * The aisle label an edit sends: a text, or null for none.
   *
   * @category models
   */
  export type Encoded = string | null
}
