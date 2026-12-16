/**
 * A form says every problem at once. The rule this file protects: pressing Save on a form with three mistakes lists
 * all three, beside their fields, not one per attempt. Each field's check runs whatever the others found.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

/**
 * The field that needs attention and a sentence explaining what to change.
 *
 * @category models
 */
export type FieldProblem<F extends string> = { readonly field: F; readonly sentence: string }

/**
 * Every problem of a form, in the form's order: each field's check is a sentence or none, and all of them run.
 *
 * **Example** (Listing only fields that need attention)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { formProblems } from "./Form.rules.ts"
 *
 * formProblems({ action: O.some("Say what was done."), detail: O.none() })
 * // => [{ field: "action", sentence: "Say what was done." }]
 * ```
 *
 * @category constructors
 */
export const formProblems = <F extends string>(checks: {
  readonly [K in F]: O.Option<string>
}): ReadonlyArray<FieldProblem<F>> =>
  A.filterMap(
    R.toEntries(checks),
    Filter.fromPredicateOption(([field, check]) => O.map(check, (sentence) => ({ field, sentence })))
  )

/**
 * The sentence for one field, when it has a problem: what a field's `FieldError` shows.
 *
 * @category getters
 */
export const problemOf: {
  /**
   * Data-last: choose a field before supplying the problems.
   *
   * **Example** (Reading a field from a list of problems)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { formProblems, problemOf } from "./Form.rules.ts"
   *
   * const problems = formProblems({ action: O.some("Say what was done.") })
   * O.getOrNull(problemOf("action")(problems))
   * // => "Say what was done."
   * ```
   */
  <F extends string>(field: F): (problems: ReadonlyArray<FieldProblem<F>>) => O.Option<string>
  /**
   * Data-first: read the sentence for a field from the supplied problems.
   *
   * **Example** (Reading a field alongside its list)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { formProblems, problemOf } from "./Form.rules.ts"
   *
   * const problems = formProblems({ action: O.some("Say what was done.") })
   * O.getOrNull(problemOf(problems, "action"))
   * // => "Say what was done."
   * ```
   */
  <F extends string>(problems: ReadonlyArray<FieldProblem<F>>, field: F): O.Option<string>
} = dual(2, <F extends string>(problems: ReadonlyArray<FieldProblem<F>>, field: F): O.Option<string> =>
  O.map(
    A.findFirst(problems, (problem) => problem.field === field),
    (problem) => problem.sentence
  )
)
