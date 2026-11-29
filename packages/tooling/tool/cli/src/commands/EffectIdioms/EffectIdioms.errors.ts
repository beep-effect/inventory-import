/**
 * Tagged errors for the `beep effect-idioms` command group.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"

const $I = $RepoCliId.create("commands/EffectIdioms/EffectIdioms.errors")

/**
 * @category errors
 */
export class EffectIdiomsError extends S.TaggedError<EffectIdiomsError, { readonly brand: unique symbol }>(
  $I`EffectIdiomsError`
)(
  "EffectIdiomsError",
  {
    message: S.String.annotateKey({ description: "Every disagreement between the install and the curated tables" })
  },
  $I.annoteError<EffectIdiomsError>("EffectIdiomsError", {
    description: "beep effect-idioms found installed modules that disagree with the curated tables."
  })
) {}

/** The encoded classification failure. */
export declare namespace EffectIdiomsError {
  export interface Encoded {
    readonly _tag: "EffectIdiomsError"
    readonly message: string
  }
}
