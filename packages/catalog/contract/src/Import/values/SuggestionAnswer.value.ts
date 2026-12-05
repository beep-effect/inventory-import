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
   * @category models
   */
  export type Encoded = AnsweredBy.Model.Encoded | Rules.Encoded
}
