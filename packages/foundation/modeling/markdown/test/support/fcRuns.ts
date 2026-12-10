/**
 * Fast-check run-count helpers for `@beep/markdown` property suites.
 *
 * @packageDocumentation
 */

import type * as Arbitrary from "effect/Arbitrary"

/**
 * Return fast-check options bounded to the requested number of generated cases.
 *
 * @category constructors
 */
export const fcRuns = (runs: number): Arbitrary.CheckOptions & { readonly runs: number } => ({
  runs
})
