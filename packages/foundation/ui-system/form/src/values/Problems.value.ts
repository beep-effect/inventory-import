/**
 * What is wrong with a form: a sentence for the form as a whole, and one for each box, by the box's path.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { $FormId } from "../internal/identity.ts"
import { FormSentence } from "./FormSentence.value.ts"

const $I = $FormId.create("Form")

/** What is wrong with a form: a sentence for the form as a whole, and one for each box, by the box's path. */
export class Problems extends S.Opaque<Problems, { readonly brand: unique symbol }>()(
  S.Struct({
    form: S.Option(FormSentence).pipe(
      $I.annoteKey("Problems.form", { description: "What is wrong that no one box holds" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fields: S.Record(S.String, S.String).pipe(
      $I.annoteKey("Problems.fields", { description: "What to change in a box, by the box's path" }),
      S.withConstructorDefault(Effect.succeed({}))
    )
  }).pipe(
    $I.annoteSchema("Problems", {
      description: "Every reason a form cannot be sent, said where it can be repaired"
    })
  )
) {
  static readonly hasFields = (problems: Problems): boolean => !R.isEmptyRecord(problems.fields)

  static readonly hasProblems = (problems: Problems): boolean => O.isSome(problems.form) || Problems.hasFields(problems)
}

/** `Problems` as it is encoded. */
export declare namespace Problems {
  export interface Encoded {
    readonly form: O.Option<FormSentence.Encoded>
    readonly fields: { readonly [x: string]: string }
  }
}

/** A form with nothing wrong. */
export const noProblems: Problems = Problems.make({})

/** A sentence about the form as a whole, with no reference, and no box. */
export const saidOfForm = (sentence: string): Problems => Problems.make({ form: FormSentence.makeOption({ sentence }) })

/** Whether anything is wrong. */
export const hasProblems = Problems.hasProblems
