/**
 * One question for the model, as the catalog asks it: what it is asked, under what name it is traced, and how long
 * its answer may be.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The longest prompt a model is sent, in characters: the model service refuses a longer one.
 *
 * @category constants
 */
export const maxModelPrompt = 100_000

/**
 * One question for the model
 *
 * **Details**
 *
 * One question for the model: what it is asked, under what name it is traced, and how long its answer may be.
 *
 * @see {@link ModelQuestion.Encoded} for fields such as `name` and `prompt`
 * @category models
 */
export class ModelQuestion extends S.Opaque<ModelQuestion, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.check(S.isMinLength(1), S.isMaxLength(40)).pipe(
      S.annotateKey({ description: "What the call is, in one word, for its trace", examples: ["suggest"] })
    ),
    prompt: S.String.check(S.isMaxLength(maxModelPrompt)).pipe(
      S.annotateKey({ description: `What the model is asked, at most ${maxModelPrompt} characters` })
    ),
    system: S.Option(S.String).pipe(
      S.annotateKey({ description: "What the model is told about its job; none for none" })
    ),
    maxOutputTokens: S.Option(S.Int.check(S.isGreaterThanOrEqualTo(1))).pipe(
      S.annotateKey({ description: "The longest answer it may give; none for the provider's own limit" })
    )
  }).pipe($I.annotate("ModelQuestion", { description: "One question for the model" }))
) {
  static readonly isPrompt = S.is(this.fields.prompt)
}
export declare namespace ModelQuestion {
  /**
   * The `ModelQuestion` shape as it is encoded.
   *
   * @see {@link ModelQuestion} for the schema that checks fields such as `name` and `prompt`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly prompt: string
    readonly system: O.Option<string>
    readonly maxOutputTokens: O.Option<number>
  }
}
