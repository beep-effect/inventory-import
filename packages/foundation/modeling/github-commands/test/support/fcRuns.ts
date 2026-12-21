/**
 * The run count of this package's property tests.
 *
 * @see {@link fcRuns} for the options shared by the property tests
 * @packageDocumentation
 */

import type * as Arbitrary from "effect/Arbitrary"

/**
 * The options of a property test that runs its property the given number of times.
 *
 * @category constructors
 */
export const fcRuns = (runs: number): Arbitrary.CheckOptions & { readonly runs: number } => ({ runs })
