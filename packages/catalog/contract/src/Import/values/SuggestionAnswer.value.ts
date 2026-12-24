/**
 * Who answered a request for suggestions, and why the rules answered when no model did.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { AiTrouble } from "../../Answer/values/AiTrouble.value.ts"
import { $I } from "../../internal/identity.ts"
import { AnsweredBy } from "../../values/AnsweredBy.value.ts"

/**
 * Why the rules provided suggestions
 *
 * **Details**
 *
 * Why the model did not provide suggestions.
 *
 * @see {@link SuggestionFallback.Encoded} for the input alternatives including `NoQuestions.Encoded` and `AllowanceUsed.Encoded`
 * @category models
 */
export const SuggestionFallback = S.TaggedUnion({
  NoQuestions: {},
  AllowanceUsed: {},
  CountedAllowanceUsed: {
    count: S.Natural.check(S.isGreaterThan(0)).annotateKey({ description: "The daily limit on model calls" })
  },
  AllowanceUnavailable: {},
  ModelFailed: {
    kind: AiTrouble.annotateKey({ description: "The trouble the model reported" })
  }
}).pipe($I.annotate("SuggestionFallback", { description: "Why the rules provided suggestions" }))
export type SuggestionFallback = typeof SuggestionFallback.Type

export declare namespace SuggestionFallback {
  /**
   * Narrows `SuggestionFallback` to records whose `_tag` is `"NoQuestions"`.
   *
   * @category models
   */
  export type NoQuestions = Extract<SuggestionFallback, { readonly _tag: "NoQuestions" }>
  /**
   * The wire representation of the `NoQuestions` case of `SuggestionFallback` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoQuestions {
    /**
     * The `NoQuestions` case of `SuggestionFallback` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoQuestions"
    }
  }
  /**
   * Narrows `SuggestionFallback` to records whose `_tag` is `"AllowanceUsed"`.
   *
   * @category models
   */
  export type AllowanceUsed = Extract<SuggestionFallback, { readonly _tag: "AllowanceUsed" }>
  /**
   * The wire representation of the `AllowanceUsed` case of `SuggestionFallback` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AllowanceUsed {
    /**
     * The `AllowanceUsed` case of `SuggestionFallback` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AllowanceUsed"
    }
  }
  /**
   * Narrows `SuggestionFallback` to records whose `_tag` is `"CountedAllowanceUsed"`. Read the decoded payload from `count`.
   *
   * @category models
   */
  export type CountedAllowanceUsed = Extract<SuggestionFallback, { readonly _tag: "CountedAllowanceUsed" }>
  /**
   * The wire representation of the `CountedAllowanceUsed` case of `SuggestionFallback` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CountedAllowanceUsed {
    /**
     * The `CountedAllowanceUsed` case of `SuggestionFallback` in its serialized form, with `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CountedAllowanceUsed"
      readonly count: number
    }
  }
  /**
   * Narrows `SuggestionFallback` to records whose `_tag` is `"AllowanceUnavailable"`.
   *
   * @category models
   */
  export type AllowanceUnavailable = Extract<SuggestionFallback, { readonly _tag: "AllowanceUnavailable" }>
  /**
   * The wire representation of the `AllowanceUnavailable` case of `SuggestionFallback` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AllowanceUnavailable {
    /**
     * The `AllowanceUnavailable` case of `SuggestionFallback` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AllowanceUnavailable"
    }
  }
  /**
   * Narrows `SuggestionFallback` to records whose `_tag` is `"ModelFailed"`. Read the decoded payload from `kind`.
   *
   * @category models
   */
  export type ModelFailed = Extract<SuggestionFallback, { readonly _tag: "ModelFailed" }>
  /**
   * The wire representation of the `ModelFailed` case of `SuggestionFallback` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ModelFailed {
    /**
     * The `ModelFailed` case of `SuggestionFallback` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ModelFailed"
      readonly kind: AiTrouble.Encoded
    }
  }
  /**
   * The encoded form accepted by the `SuggestionFallback` schema.
   *
   * @see {@link SuggestionFallback} for the schema that distinguishes the cases including `NoQuestions.Encoded` and `AllowanceUsed.Encoded`
   * @category models
   */
  export type Encoded =
    | NoQuestions.Encoded
    | AllowanceUsed.Encoded
    | CountedAllowanceUsed.Encoded
    | AllowanceUnavailable.Encoded
    | ModelFailed.Encoded
}

/**
 * The model or rules that provided suggestions
 *
 * **Details**
 *
 * Who provided suggestions for an import.
 *
 * @see {@link SuggestionAnswer.Encoded} for the input alternatives `AnsweredBy.Model.Encoded` and `Rules.Encoded`
 * @see {@link SuggestionFallback} for why the rules supplied the answer
 * @category models
 */
export const SuggestionAnswer = S.Union([
  AnsweredBy.cases.Model,
  S.TaggedStruct("Rules", {
    cause: SuggestionFallback.annotateKey({ description: "Why the rules answered instead of a model" })
  })
]).pipe(
  $I.annotate("SuggestionAnswer", { description: "The model or rules that provided suggestions" }),
  S.toTaggedUnion("_tag")
)
export type SuggestionAnswer = typeof SuggestionAnswer.Type

export declare namespace SuggestionAnswer {
  /**
   * Narrows `SuggestionAnswer` to records whose `_tag` is `"Rules"`. Read the decoded payload from `cause`.
   *
   * @category models
   */
  export type Rules = Extract<SuggestionAnswer, { readonly _tag: "Rules" }>
  /**
   * The wire representation of the `Rules` case of `SuggestionAnswer` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Rules {
    /**
     * The `Rules` case of `SuggestionAnswer` in its serialized form, with `cause`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Rules"
      readonly cause: SuggestionFallback.Encoded
    }
  }
  /**
   * The encoded form accepted by the `SuggestionAnswer` schema.
   *
   * @see {@link SuggestionAnswer} for the schema that distinguishes the cases `AnsweredBy.Model.Encoded` and `Rules.Encoded`
   * @category models
   */
  export type Encoded = AnsweredBy.Model.Encoded | Rules.Encoded
}
