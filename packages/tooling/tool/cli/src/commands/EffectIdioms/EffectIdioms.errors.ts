/**
 * Tagged errors for the `beep effect-idioms` command group.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * beep effect-idioms found installed modules that disagree with the curated tables.
 *
 * @see {@link EffectIdiomsError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class EffectIdiomsError extends S.TaggedError<EffectIdiomsError, { readonly brand: unique symbol }>(
  $I.id("EffectIdiomsError")
)(
  "EffectIdiomsError",
  {
    message: S.String.annotateKey({ description: "Every disagreement between the install and the curated tables" })
  },
  {
    description: "beep effect-idioms found installed modules that disagree with the curated tables."
  }
) {}

export declare namespace EffectIdiomsError {
  /**
   * The encoded classification failure.
   *
   * @see {@link EffectIdiomsError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "EffectIdiomsError"
    readonly message: string
  }
}
