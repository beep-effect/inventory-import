/**
 * What several of the table's tests read their answers with, the package's and the experiment's: a drawn cell as the
 * markup it shows, the refusals of a derivation that failed, and a property check that held.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import type * as A from "effect/Array"
import * as Result from "effect/Result"

import * as ReactDOMServer from "react-dom/server"

import type { UntypedField } from "@beep/table-schema/UntypedField.schema"

import { Drawn } from "@inventory/data-table/Kit.rules"

/**
 * A drawn cell as one line a test compares: the case's name, with what it expected or why it refused, or the markup
 * of the element it shows.
 *
 * @category formatting
 */
export const markup = (drawn: Drawn): string =>
  Drawn.$match(drawn, {
    Blank: () => "Blank",
    Missing: () => "Missing",
    Mismatch: ({ expected }) => `Mismatch ${expected}`,
    Refused: ({ reason }) => `Refused ${reason}`,
    Shown: ({ element }) => ReactDOMServer.renderToStaticMarkup(element)
  })

/**
 * The fields a derivation refused, each with its path and reason; a derivation that succeeded throws.
 *
 * @category getters
 */
export const refusals = <A>(
  result: Result.Result<A, A.NonEmptyReadonlyArray<UntypedField>>
): ReadonlyArray<{ readonly path: ReadonlyArray<string>; readonly reason: unknown }> =>
  result.pipe(Result.flip, Result.getOrThrow)

/**
 * Asserts a property check held, showing its counterexample when it did not.
 *
 * @category predicates
 */
export const passed = <A, E>(result: Arbitrary.CheckResult<A, E>): void => {
  expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
}
