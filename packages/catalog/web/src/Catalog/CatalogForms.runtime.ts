/**
 * The catalog's forms, made once from the app's words: `@inventory/form` is handed `sayCause` for any failure and the
 * reader of a refused request's issues, so a refusal lands on its box and anything else is said as every screen of
 * the app says it. Each form of the catalog (`*.form.ts`) is made with `catalogForms.make`. The one thing not to
 * break: no form here calls `@inventory/form`'s `makeForms` again, so no two forms say one failure two ways.
 *
 * @packageDocumentation
 */

import { formIssueFormatter } from "@beep/locale/IssueWords"
import type { WordsShape } from "@beep/locale/Words"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { formIssuesOfRequest, sayCause } from "@inventory/client/SayError.rules"
import { makeForms } from "@inventory/form/Form.runtime"

/**
 * Makes one form of the catalog: its schema, its rules across boxes and its submit, with the app's words.
 *
 * **Details**
 *
 * For a dimensions editor, use its field schema and a submit function that formats the decoded measurements.
 *
 * @category constructors
 */
export const catalogFormsFor = (words: WordsShape) =>
  makeForms({
    // A defect is said as every screen says it, and a failure on our side keeps its reference.
    formatIssue: formIssueFormatter(words),
    say: sayCause({ fields: {} }),
    issues: formIssuesOfRequest
  })

/**
 * The English form runtime for catalog screens.
 *
 * @category constants
 */
export const catalogForms = catalogFormsFor(englishWords)
