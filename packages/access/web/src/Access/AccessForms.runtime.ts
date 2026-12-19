/**
 * The access screens' forms, made once from the app's words: {@link accessFormsFor} supplies the `make` used for
 * Add person, sign-in and sign-up. The one thing a reader must not break: a failure reaches the person only in the
 * words {@link sayCause} supplies, a server's refusal of a request included. The server's own message for a box is
 * a schema's text for whoever debugs, so {@link formIssuesOfRequest} supplies field issues for the app to word
 * instead.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { formIssueFormatter } from "@beep/locale/IssueWords"
import type { WordsShape } from "@beep/locale/Words"

import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { failureOf, formIssuesOfRequest, sayCause } from "@inventory/client/SayError.rules"
import { makeForms } from "@inventory/form/Form.runtime"

import { $I } from "../internal/identity.ts"

/**
 * Build access forms with the field wording chosen by the screen, passing its formatter to {@link makeForms}.
 * {@link accessFormsFor} supplies the standard wording.
 *
 * @category constructors
 */
export const accessFormsWith = (formatIssue: ReturnType<typeof formIssueFormatter>) =>
  makeForms({
    formatIssue,
    // A defect of a write is said as one that may have gone through, as every screen says it (`failureOf`), and a
    // failure on our side keeps its reference, which the form's alert draws under the sentence.
    // A piece of the page's code that did not load is said with its title in the sentence ("A newer version is out.
    // Reload to carry on."): the sign-in form draws its problem as a line with no title, where "Reload to carry on."
    // alone would not say why.
    say: (cause) =>
      cause.pipe(
        sayCause({ fields: {} }),
        O.map((said) =>
          cause.pipe(failureOf, O.exists(ChunkNotLoaded.is))
            ? { ...said, sentence: `${said.title}. ${said.sentence}` }
            : said
        )
      ),
    issues: formIssuesOfRequest
  })

/**
 * Build the access screen forms with validation messages in the reader’s language. Pass the reader’s {@link WordsShape} to {@link formIssueFormatter} and use the result with {@link accessFormsWith}.
 *
 * @category constructors
 */
export const accessFormsFor = (words: WordsShape) => accessFormsWith(formIssueFormatter(words))

const formPressFailedTag = "FormPressFailed"

class FormPressFailed extends S.TaggedError<FormPressFailed, { readonly brand: unique symbol }>(
  $I.id("FormPressFailed")
)(
  "FormPressFailed",
  { cause: S.Defect({ includeStack: true }) },
  { description: "TanStack could not finish handling a form press." }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => FormPressFailed.make({ cause })
}

/** A form press can reject independently of the submit atom's typed refusal. {@link reportFormPress} logs that
 * rejection.
 *
 * @category programs
 */
export const submitForm = Effect.fnUntraced(function* (
  press: Parameters<typeof Effect.promise>[0]
): Effect.fn.Return<void, FormPressFailed> {
  yield* Effect.tryPromise({ try: press, catch: FormPressFailed.fromCause })
})

/** Logs a rejection from {@link submitForm} while the submit atom retains responsibility for its own refusals.
 *
 * @category programs
 */
export const reportFormPress = (message: string) => (press: Parameters<typeof submitForm>[0]) =>
  submitForm(press).pipe(
    Effect.catchTag(formPressFailedTag, () =>
      Effect.logError(message).pipe(Effect.annotateLogs({ "error.type": formPressFailedTag }))
    )
  )
