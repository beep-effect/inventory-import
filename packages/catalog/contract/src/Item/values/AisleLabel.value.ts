/**
 * Free text identifying where an item is kept.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../../internal/identity.ts"

const LabelText = S.NonEmptyString.check(S.isPattern(/\S/u))

/**
 * Free text identifying where an item is kept
 *
 * **Details**
 *
 * Blank text is read as an absent label. An absent label is stored and sent as null.
 *
 * @category models
 */
export const AisleLabel = S.OptionFromNullOr(S.String).pipe(
  S.decodeTo(
    S.Option(LabelText),
    SchemaTransformation.transform({
      decode: O.filter(S.is(LabelText)),
      encode: identity
    })
  ),
  $I.annotate("AisleLabel", { description: "Free text identifying where an item is kept" })
)

export type AisleLabel = typeof AisleLabel.Type
export declare namespace AisleLabel {
  /**
   * The saved label on the wire, with null representing a blank label.
   *
   * @category models
   */
  export type Encoded = string | null
}
