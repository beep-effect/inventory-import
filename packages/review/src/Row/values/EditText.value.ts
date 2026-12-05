/**
 * The edit box keeps exactly what the person typed and derives what can be submitted. Identity `EditText`, as in
 * `internal/schema/EditText.schema.ts`, where it was first written.
 *
 * @packageDocumentation
 */

import * as Eq from "effect/Equal"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { cellTextMax } from "../../Draft/values/CellText.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The form's submitted text: outside spaces removed, a blank box never submitted, and never more than a spreadsheet
 * cell holds (the decision it writes is `CellText`).
 */
const SubmittedText = S.Trim.check(S.isNonEmpty(), S.isMaxLength(cellTextMax)).pipe(
  $I.annotate("SubmittedText", {
    description: "The edit form's trimmed, nonempty submitted text, at most a spreadsheet cell's 32,767 characters"
  })
)

const trimmedOf = S.decodeOption(S.Trim)

const submissionOf = S.decodeOption(SubmittedText)
const fromText = (text: string) => ({ text, submission: submissionOf(text) })

/** The box's raw text and the checked value it can submit. */
class EditTextShape extends S.Opaque<EditTextShape, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The person's exact text in the box" })),
    submission: SubmittedText.pipe(
      S.toType,
      S.Option,
      S.annotateKey({ description: "The trimmed, nonempty value, or none for a blank box or one over the limit" })
    )
  })
    .check(
      S.makeFilter(({ text, submission }) => Eq.equals(submission, submissionOf(text)), {
        description: "The submission is derived from the raw text"
      })
    )
    .pipe($I.annotate("EditTextShape", { description: "The edit form's raw input and checked submission" }))
) {}

const CheckedEditText = EditTextShape.pipe(
  S.decodeTo(
    S.declare(S.is(EditTextShape), {
      toCodecArbitrary: () =>
        S.link<EditTextShape>()(S.String, {
          decode: SchemaGetter.transform((text) => EditTextShape.make(fromText(text))),
          encode: SchemaGetter.transform(({ text }) => text)
        })
    })
  ),
  $I.annotate("CheckedEditText", { description: "The box's raw text and the checked value it can submit." })
)

const EditTextFromRaw = S.String.pipe(
  S.decodeTo(CheckedEditText, {
    decode: SchemaGetter.transform(fromText),
    encode: SchemaGetter.transform(({ text }) => text)
  }),
  $I.annotate("EditTextFromRaw", {
    description: "An edit form keeps the raw text and derives its trimmed submission"
  })
)
/**
 * The form's checked input and its raw-text codec.
 *
 * @category constants
 */
export const EditText = {
  shape: EditTextShape,
  decoded: CheckedEditText,
  codec: EditTextFromRaw
}

const decodeEdit = S.decodeResult(EditText.codec)

/**
 * The box's text as the form holds it: what was typed, and the value it can submit.
 *
 * @category getters
 */
export const readEdit = (text: string) => Result.getOrThrowWith(decodeEdit(text), identity)

/**
 * Whether the box holds more than a spreadsheet cell can, once its outside spaces are removed: the form then says so
 * and keeps the text, and Save stays off.
 *
 * **Example** (Detecting an edit beyond the spreadsheet limit)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { readEdit } from "@inventory/review/Row/values/EditText.value"
 * import { tooLong } from "@inventory/review/Row/values/EditText.value"
 *
 * tooLong(readEdit(Str.repeat(32768)("x"))) // => true
 * ```
 *
 * @category predicates
 */
export const tooLong = (edit: EditTextShape): boolean =>
  O.exists(trimmedOf(edit.text), (text) => text.length > cellTextMax)
