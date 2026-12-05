/**
 * The run count of this package's property tests.
 *
 * @packageDocumentation
 */

import type * as Arbitrary from "effect/Arbitrary"

/**
 * Runs each property this many times unless a test asks for its own count.
 *
 * @category constants
 */
export const DEFAULT_FC_NUM_RUNS = 100

/**
 * The options of a property test: the count it asks for, or the default.
 *
 * @category constructors
 */
export const fcRuns = (inline?: number): Arbitrary.CheckOptions & { readonly runs: number } => ({
  runs: inline ?? DEFAULT_FC_NUM_RUNS
})
