/**
 * What is wrong with a form: a sentence for the form as a whole, and one for each box, by the box's path.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { FormSentence } from "./FormSentence.value.ts"

/**
 * Every reason a form cannot be sent, said where it can be repaired
 *
 * **Details**
 *
 * What is wrong with a form: a sentence for the form as a whole, and one for each box, by the box's path.
 *
 * @see {@link Problems.Encoded} for the `form` and `fields` fields
 * @category models
 */
export class Problems extends S.Opaque<Problems, { readonly brand: unique symbol }>()(
  S.Struct({
    form: S.Option(FormSentence).pipe(
      S.annotateKey({ description: "What is wrong that no one box holds" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fields: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "What to change in a box, by the box's path" }),
      S.withConstructorDefault(Effect.succeed({}))
    )
  }).pipe(
    $I.annotate("Problems", {
      description: "Every reason a form cannot be sent, said where it can be repaired"
    })
  )
) {
  static readonly hasFields = (problems: Problems): boolean => !R.isEmptyReadonlyRecord(problems.fields)

  static readonly hasProblems = (problems: Problems): boolean => O.isSome(problems.form) || Problems.hasFields(problems)

  static readonly decodeUnknownOption = S.decodeUnknownOption(Problems)
}

export declare namespace Problems {
  /**
   * The form-level problem and the problems recorded against field paths.
   *
   * @see {@link Problems} for the schema that checks the `form` and `fields` fields
   * @category models
   */
  export interface Encoded {
    readonly form: O.Option<FormSentence.Encoded>
    readonly fields: { readonly [x: string]: string }
  }
}

/**
 * A form with nothing wrong.
 *
 * @category constructors
 */
export const noProblems: Problems = Problems.make({})

/** A sentence about the form as a whole, with no reference, and no box.
 *
 * @category constructors
 */
export const saidOfForm = (sentence: string): Problems => Problems.make({ form: FormSentence.makeOption({ sentence }) })

/** Whether anything is wrong.
 *
 * @category predicates
 */
export const hasProblems = Problems.hasProblems
