/**
 * The access screens' forms, made once from the app's words: `accessForms.make(...)` defines a form here (Add person
 * now, sign-in and sign-up next). The one thing a reader must not break: a failure reaches the person only in
 * `sayError`'s words, a server's refusal of a request included. The server's own message for a box is a schema's
 * text for whoever debugs, so a box it refused is said in the sentence `sayError` says of that box, never in it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpApiError from "effect/http-api/HttpApiError"

import { sayCause, sayError } from "@inventory/client/SayError"
import type { PathIssue } from "@inventory/form/Form"
import { makeForms } from "@inventory/form/FormHook"

/**
 * One issue of a refused request as a form's: a value of the payload is a box, by the path under `payload`; any other
 * part of the request (its address, its query) is no box, so it is said of the form. Its sentence is `sayError`'s for
 * that issue alone ("Email was not accepted. Check it and try again.").
 */
const asFormIssue = (issue: {
  readonly path: ReadonlyArray<string | number>
  readonly message: string
}): PathIssue => ({
  path: O.match(A.head(issue.path), {
    onNone: A.empty,
    onSome: (slot) => (slot === "payload" ? A.drop(issue.path, 1) : A.empty())
  }),
  message: sayError(HttpApiError.BadRequestProblem.make({ errors: [issue] }), { fields: {} }).sentence
})

/**
 * The issues a refused request names, each on its box: a `BadRequestProblem` that lists them. One that lists none is
 * left to `sayError` whole, as any other failure is.
 */
const requestIssues = (error: unknown): O.Option<ReadonlyArray<PathIssue>> =>
  S.is(HttpApiError.BadRequestProblem)(error)
    ? O.map(O.filter(O.fromUndefinedOr(error.errors), A.isReadonlyArrayNonEmpty), A.map(asFormIssue))
    : O.none()

/** The `make` of every form of the access screens. */
export const accessForms = makeForms({
  // A defect of a write is said as one that may have gone through, as every screen says it (`failureOf`).
  say: (cause) => O.map(sayCause(cause, { fields: {} }), (said) => said.sentence),
  issues: requestIssues
})
