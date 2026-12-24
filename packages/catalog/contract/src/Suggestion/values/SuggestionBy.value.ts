/**
 * Who made a suggestion: a language model, named, or a fixed rule. A union and its cases are one value, with its
 * constructors.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Who suggested it: a language model, or a rule
 *
 * **Details**
 *
 * Who made a suggestion: a language model, or a fixed rule.
 *
 * @see {@link SuggestionByKind.Encoded} for the input alternatives `"Model"` and `"Rule"`
 * @category models
 */
export const SuggestionByKind = LiteralKit(["Model", "Rule"]).pipe(
  $I.annotate("SuggestionByKind", {
    description: "Who suggested it: a language model, or a rule"
  })
)
export type SuggestionByKind = typeof SuggestionByKind.Type
export declare namespace SuggestionByKind {
  /**
   * The encoded value of `SuggestionByKind`, written out.
   *
   * @see {@link SuggestionByKind} for the schema that distinguishes the cases `"Model"` and `"Rule"`
   * @category models
   */
  export type Encoded = "Model" | "Rule"
}

/**
 * The longest model name a suggestion keeps, as the provider reported it.
 *
 * @category constants
 */
export const maxModelLength = 200

class SuggestedByModel extends S.Opaque<SuggestedByModel, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Model"),
    model: S.String.check(S.isMinLength(1), S.isMaxLength(maxModelLength)).pipe(
      S.annotateKey({ description: "The model that suggested it, as the provider reported it" })
    )
  }).pipe($I.annotate("SuggestedByModel", { description: "A language model suggested it" }))
) {}

class SuggestedByRule extends S.Opaque<SuggestedByRule, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Rule") }).pipe(
    $I.annotate("SuggestedByRule", {
      description: "A fixed rule suggested it"
    })
  )
) {}

/**
 * Who suggested it: a model, named, or a rule
 *
 * **Details**
 *
 * Who made a suggestion: a model, named, or a rule.
 *
 * @see {@link SuggestionBy.Encoded} for the cases tagged `Model` and `Rule`
 * @category models
 */
export const SuggestionBy = SuggestionByKind.mapMembers(() => Tuple.make(SuggestedByModel, SuggestedByRule)).pipe(
  $I.annotate("SuggestionBy", { description: "Who suggested it: a model, named, or a rule" }),
  S.toTaggedUnion("kind")
)
export type SuggestionBy = typeof SuggestionBy.Type
export declare namespace SuggestionBy {
  /**
   * `SuggestionBy` on the wire.
   *
   * @see {@link SuggestionBy} for the schema that checks the cases tagged `Model` and `Rule`
   * @category models
   */
  export type Encoded = { readonly kind: "Model"; readonly model: string } | { readonly kind: "Rule" }
}

/**
 * Suggested by `model`.
 *
 * @category constructors
 */
export const suggestedByModel = (model: string): SuggestionBy => SuggestedByModel.make({ model })
/**
 * Suggested by a rule.
 *
 * @category constants
 */
export const suggestedByRule: SuggestionBy = SuggestedByRule.make({})
