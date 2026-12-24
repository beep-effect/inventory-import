/**
 * The one way a model call fails through this driver, as one of the five troubles a product can word.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import type * as AiError from "effect/ai/AiError"

import type { ModelTrouble } from "./OpenRouter.schema.ts"
import { Trouble, troubleOf } from "./OpenRouter.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * No model could answer
 *
 * **Details**
 *
 * No model could answer. `trouble` says which kind; `retryable` whether trying again later may help. The provider's
 * own text went to the log, never into this error.
 *
 * @see {@link ModelUnavailable.Encoded} for fields such as `_tag` and `trouble`
 * @category errors
 */
export class ModelUnavailable extends S.TaggedError<ModelUnavailable, { readonly brand: unique symbol }>(
  $I.id("ModelUnavailable")
)("ModelUnavailable", Trouble.fields, { description: "No model could answer" }) {
  /** Classify the provider refusal with the same rules used to decide whether to retry. */
  static readonly fromProviderError = (cause: AiError.AiError) =>
    cause.pipe(troubleOf, (trouble) => ModelUnavailable.make(trouble))

  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)
}

export declare namespace ModelUnavailable {
  /**
   * The model refusal, with the kind of failure and whether it may be retried.
   *
   * @see {@link ModelUnavailable} for the schema that checks fields such as `_tag` and `trouble`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ModelUnavailable"
    readonly trouble: ModelTrouble.Encoded
    readonly retryable: boolean
  }
}
