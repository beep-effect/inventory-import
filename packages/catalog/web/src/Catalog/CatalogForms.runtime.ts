/**
 * The catalog's forms, made once from the app's words: `@inventory/form` is handed `sayCause` for any failure and the
 * reader of a refused request's issues, so a refusal lands on its box and anything else is said as every screen of
 * the app says it. Each form of the catalog (`*.form.ts`) is made with `catalogForms.make`. The one thing not to
 * break: no form here calls `@inventory/form`'s `makeForms` again, so no two forms say one failure two ways.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpApiError from "effect/http-api/HttpApiError"

import { formIssueFormatter } from "@beep/locale/IssueWords"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { sayCause, sayError, sayRequestIssue } from "@inventory/client/SayError.rules"
import type { PathIssue } from "@inventory/form/Form.rules"
import { makeForms } from "@inventory/form/Form.runtime"
import { RequestRejected } from "@inventory/kernel/RequestValidation"

/**
 * One issue of a refused request as a form's, read as the access screens read it (their `Access/AccessForms.runtime.ts`): a value
 * of the payload is a box, by its path under `payload`; any other part of the request is said of the form. Its
 * sentence is the one `sayError` says of that issue, never the server's own text.
 */
const asFormIssue = (issue: { readonly path: ReadonlyArray<string | number> }): PathIssue => ({
  path: O.match(A.head(issue.path), {
    onNone: A.empty,
    onSome: (slot) => (slot === "payload" ? A.drop(issue.path, 1) : A.empty())
  }),
  message: sayRequestIssue(issue.path, { fields: {} })
})

/**
 * The issues a refused request names, each on its box: a `BadRequestProblem` that lists them, said once to the app's
 * log as every failure is. One that lists no issue is left to `sayCause` whole.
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

/**
 * Makes one form of the catalog: its schema, its rules across boxes and its submit, with the app's words.
 *
 * @example catalogForms.make({ schema: DimensionsForm, submit: (sizes) => Effect.succeed(dimensionsText(sizes)) })
 */
export const catalogForms = makeForms({
  // A defect is said as every screen says it, and a failure on our side keeps its reference.
  formatIssue: formIssueFormatter(englishWords),
  say: sayCause({ fields: {} }),
  issues: requestIssues
})
