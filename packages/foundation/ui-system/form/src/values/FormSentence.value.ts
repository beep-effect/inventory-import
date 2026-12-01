/**
 * What is said of a form as a whole: the sentence, and the reference of a failure on our side.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $FormId } from "../internal/identity.ts"

const $I = $FormId.create("Form")

/**
 * What is said of a form as a whole: the sentence, and the reference of a failure on our side, the id a person quotes
 * (`docs/standards/errors.md`), drawn on a line of its own under it. A refusal has none.
 */
export class FormSentence extends S.Opaque<FormSentence, { readonly brand: unique symbol }>()(
  S.Struct({
    sentence: S.String.pipe($I.annoteKey("FormSentence.sentence", { description: "What happened, and what to do" })),
    reference: S.Option(S.String).pipe(
      $I.annoteKey("FormSentence.reference", { description: "The reference of a failure on our side, if any" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annoteSchema("FormSentence", {
      description: "A sentence said of a whole form, with the reference of a failure on our side"
    })
  )
) {
  static readonly is = S.is(FormSentence)
}

/** `FormSentence` as it is encoded. */
export declare namespace FormSentence {
  export interface Encoded {
    readonly sentence: string
    readonly reference: O.Option<string>
  }
}
