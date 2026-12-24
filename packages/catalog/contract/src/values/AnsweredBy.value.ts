/**
 * WHO ANSWERED. Every result a model may have helped with says which one produced it: a model (and whether it was a
 * fallback), or the rules, with the reason no model was used. One shape for every feature, so the screen says it the
 * same way everywhere and the table assistant does not keep a second one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { AiProvider } from "../Answer/values/AiProvider.value.ts"
import { $I } from "../internal/identity.ts"

/**
 * Which one answered: a model, or the rules when no model could.
 *
 * **Details**
 *
 * Who produced a result that a model may have helped with: a model (which provider and model, and whether it was a
 * fallback) or the rules (the non-AI path, with the reason the model was not used). The screen says which.
 *
 * An `AnsweredBy` value.
 * The encoded value of `AnsweredBy`, and each of its cases with its own.
 *
 * @see {@link AnsweredBy.Encoded} for the input alternatives `Model.Encoded` and `Rules.Encoded`
 * @category models
 */
export const AnsweredBy = S.TaggedUnion({
  Model: {
    provider: AiProvider,
    model: S.String.annotateKey({ description: "The model that answered, as the provider reported it." }),
    fallback: S.Boolean.annotateKey({
      description: "True when it was not the first model of the first provider: a fallback answered."
    })
  },
  Rules: {
    reason: S.String.annotateKey({ description: "Why no model answered, in words for the person." })
  }
}).pipe($I.annotate("AnsweredBy", { description: "Which one answered: a model, or the rules when no model could." }))
export type AnsweredBy = typeof AnsweredBy.Type
export declare namespace AnsweredBy {
  /**
   * Narrows `AnsweredBy` to records whose `_tag` is `"Model"`.
   *
   * @category models
   */
  export type Model = Extract<AnsweredBy, { readonly _tag: "Model" }>
  /**
   * The wire representation of the `Model` case of `AnsweredBy` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Model {
    /**
     * The `Model` case of `AnsweredBy` in its serialized form, with `provider`, `model`, `fallback`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Model"
      readonly provider: AiProvider.Encoded
      readonly model: string
      readonly fallback: boolean
    }
  }
  /**
   * Narrows `AnsweredBy` to records whose `_tag` is `"Rules"`. Read the decoded payload from `reason`.
   *
   * @category models
   */
  export type Rules = Extract<AnsweredBy, { readonly _tag: "Rules" }>
  /**
   * The wire representation of the `Rules` case of `AnsweredBy` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Rules {
    /**
     * The `Rules` case of `AnsweredBy` in its serialized form, with `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Rules"
      readonly reason: string
    }
  }
  /**
   * The encoded form accepted by the `AnsweredBy` schema.
   *
   * @see {@link AnsweredBy} for the schema that distinguishes the cases `Model.Encoded` and `Rules.Encoded`
   * @category models
   */
  export type Encoded = Model.Encoded | Rules.Encoded
}
