/**
 * What is said of a form as a whole: the sentence, and the reference of a failure on our side.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A sentence said of a whole form, with the reference of a failure on our side
 *
 * **Details**
 *
 * What is said of a form as a whole: the sentence, and the reference of a failure on our side, the id a person quotes
 * when reporting the failure. The form draws the reference below the sentence. A routine refusal carries no reference.
 *
 * @see {@link FormSentence.Encoded} for the `sentence` and `reference` fields
 * @category models
 */
export class FormSentence extends S.Opaque<FormSentence, { readonly brand: unique symbol }>()(
  S.Struct({
    sentence: S.String.pipe(S.annotateKey({ description: "What happened, and what to do" })),
    reference: S.Option(S.String).pipe(
      S.annotateKey({ description: "The reference of a failure on our side, if any" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("FormSentence", {
      description: "A sentence said of a whole form, with the reference of a failure on our side"
    })
  )
) {
  static readonly is = S.is(FormSentence)

  static readonly decodeUnknownOption = S.decodeUnknownOption(FormSentence)
}

export declare namespace FormSentence {
  /**
   * The form-level sentence and its optional reference.
   *
   * @see {@link FormSentence} for the schema that checks the `sentence` and `reference` fields
   * @category models
   */
  export interface Encoded {
    readonly sentence: string
    readonly reference: O.Option<string>
  }
}
