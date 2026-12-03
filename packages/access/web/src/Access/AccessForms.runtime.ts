/**
 * The access screens' forms, made once from the app's words: `accessForms.make(...)` defines a form here (Add person,
 * and sign-in and sign-up). The one thing a reader must not break: a failure reaches the person only in
 * `sayError`'s words, a server's refusal of a request included. The server's own message for a box is a schema's
 * text for whoever debugs, so a box it refused is said in the sentence `sayError` says of that box, never in it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpApiError from "effect/http-api/HttpApiError"

import * as English from "@beep/locale/English"
import { formIssueFormatter } from "@beep/locale/IssueWords"

import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { failureOf, sayCause, sayError, sayRequestIssue } from "@inventory/client/SayError.rules"
import type { PathIssue } from "@inventory/form/Form.rules"
import { makeForms } from "@inventory/form/Form.runtime"
import { RequestRejected } from "@inventory/kernel/RequestValidation"

import { $AccessWebId } from "../internal/identity.ts"

const $I = $AccessWebId.create("Forms")

/**
 * One issue of a refused request as a form's: a value of the payload is a box, by the path under `payload`; any other
 * part of the request (its address, its query) is no box, so it is said of the form. Its sentence is the one `sayError`
 * says of that issue ("Email was not accepted. Check it and try again.").
 */
const asFormIssue = (issue: { readonly path: ReadonlyArray<string | number> }): PathIssue => ({
  path: O.match(A.head(issue.path), {
    onNone: A.empty,
    onSome: (slot) => (slot === "payload" ? A.drop(issue.path, 1) : A.empty())
  }),
  message: sayRequestIssue(issue.path, { fields: {} })
})

/**
 * The issues a refused request names, each on its box: a `BadRequestProblem` that lists them. The refusal is said
 * once, as every failure the screen meets is, so the app's log holds one line for it (`installFailureReporting`); a
 * refusal has no reference, so nothing else of it is shown. One that lists no issue is left to `sayError` whole.
 */
const requestIssues = (error: unknown): O.Option<ReadonlyArray<PathIssue>> =>
  S.is(HttpApiError.BadRequestProblem)(error) || S.is(RequestRejected)(error)
    ? O.map(
        O.filter(
          O.fromUndefinedOr<ReadonlyArray<{ readonly path: ReadonlyArray<string | number> }> | undefined>(error.errors),
          A.isReadonlyArrayNonEmpty
        ),
        (issues) => {
          sayError(error, { fields: {} })
          return A.map(issues, asFormIssue)
        }
      )
    : O.none()

/** The `make` of every form of the access screens. */
export const accessForms = makeForms({
  formatIssue: formIssueFormatter(English.words),
  // A defect of a write is said as one that may have gone through, as every screen says it (`failureOf`), and a
  // failure on our side keeps its reference, which the form's alert draws under the sentence.
  // A piece of the page's code that did not load is said with its title in the sentence ("A newer version is out.
  // Reload to carry on."): the sign-in form draws its problem as a line with no title, where "Reload to carry on."
  // alone would not say why.
  say: (cause) =>
    O.map(sayCause(cause, { fields: {} }), (said) =>
      O.exists(failureOf(cause), S.is(ChunkNotLoaded)) ? { ...said, sentence: `${said.title}. ${said.sentence}` } : said
    ),
  issues: requestIssues
})

const formPressFailedTag = "FormPressFailed"

class FormPressFailed extends S.TaggedError<FormPressFailed, { readonly brand: unique symbol }>()(
  formPressFailedTag,
  { cause: S.Defect({ includeStack: true }) },
  $I.annote(formPressFailedTag, { description: "TanStack could not finish handling a form press." })
) {}

/** A form press can reject independently of the submit atom's typed refusal. */
export const submitForm = Effect.fnUntraced(function* (
  press: Parameters<typeof Effect.promise>[0]
): Effect.fn.Return<void, FormPressFailed> {
  yield* Effect.tryPromise({ try: press, catch: (cause) => FormPressFailed.make({ cause }) })
})

/** Reports a rejected form press while the submit atom retains responsibility for its own refusals. */
export const reportFormPress = (message: string) => (press: Parameters<typeof submitForm>[0]) =>
  submitForm(press).pipe(
    Effect.catchTag(formPressFailedTag, () =>
      Effect.logError(message).pipe(Effect.annotateLogs({ "error.type": formPressFailedTag }))
    )
  )
