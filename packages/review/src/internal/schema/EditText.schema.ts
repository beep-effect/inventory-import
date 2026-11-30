/**
 * The edit box keeps exactly what the person typed and derives what can be submitted.
 *
 * @packageDocumentation
 */

import * as Eq from "effect/Equal"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { $ReviewId } from "../identity.ts"

const $I = $ReviewId.create("EditText")

/** The form's submitted text: outside spaces removed, and a blank box never submitted. */
const SubmittedText = S.Trim.check(S.isNonEmpty()).pipe(
  $I.annoteSchema("SubmittedText", {
    description: "The edit form's trimmed, nonempty submitted text"
  })
)

const submissionOf = S.decodeOption(SubmittedText)
const fromText = (text: string) => ({ text, submission: submissionOf(text) })

/** The box's raw text and the checked value it can submit. */
class EditText extends S.Opaque<EditText, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The person's exact text in the box" })),
    submission: SubmittedText.pipe(
      S.toType,
      S.Option,
      S.annotateKey({ description: "The trimmed, nonempty value, or none for a blank box" })
    )
  })
    .check(
      S.makeFilter(({ text, submission }) => Eq.equals(submission, submissionOf(text)), {
        description: "The submission is derived from the raw text"
      })
    )
    .pipe($I.annoteSchema("EditText", { description: "The edit form's raw input and checked submission" }))
) {}

const CheckedEditText = EditText.pipe(
  S.decodeTo(
    S.declare(S.is(EditText), {
      toCodecArbitrary: () =>
        S.link<EditText>()(S.String, {
          decode: SchemaGetter.transform((text) => EditText.make(fromText(text))),
          encode: SchemaGetter.transform(({ text }) => text)
        })
    })
  )
)

const EditTextFromRaw = S.String.pipe(
  S.decodeTo(CheckedEditText, {
    decode: SchemaGetter.transform(fromText),
    encode: SchemaGetter.transform(({ text }) => text)
  }),
  $I.annoteSchema("EditTextFromRaw", {
    description: "An edit form keeps the raw text and derives its trimmed submission"
  })
)
/** The form's checked input and its raw-text codec. */
export const editText = {
  shape: EditText,
  decoded: CheckedEditText,
  codec: EditTextFromRaw
}
