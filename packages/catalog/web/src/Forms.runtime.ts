/**
 * The catalog's forms, made once from the app's words: `@inventory/form` is handed `sayError` for any failure and the
 * reader of a refused request's issues, so a refusal lands on its box and anything else is said as every screen of
 * the app says it. Each form of the catalog (`*.form.ts`) is made with `catalogForms.make`. The one thing not to
 * break: no form here calls `@inventory/form`'s `makeForms` again, so no two forms say one failure two ways.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpApiError from "effect/http-api/HttpApiError"

import { sayError } from "@inventory/client/SayError"
import { makeForms } from "@inventory/form/FormHook"

/**
 * Makes one form of the catalog: its schema, its rules across boxes and its submit, with the app's words.
 *
 * @example catalogForms.make({ schema: DimensionsForm, submit: (sizes) => Effect.succeed(dimensionsText(sizes)) })
 */
export const catalogForms = makeForms({
  say: (error) => sayError(error, { fields: {} }).sentence,
  // A request the server refused box by box: its issues, each with the path of the box it is about.
  issues: (error) => (S.is(HttpApiError.BadRequestProblem)(error) ? O.fromUndefinedOr(error.errors) : O.none())
})
