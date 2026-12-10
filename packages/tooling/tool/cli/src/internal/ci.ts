/**
 * How the CI variable is read, once for every command that asks whether it runs on CI.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

/**
 * Whether a run is on CI, from the value of the `CI` variable: exactly `true`, as GitHub's runner sets it.
 *
 * @category predicates
 */
export const onCi = (value: O.Option<string>): boolean => O.contains(value, "true")
