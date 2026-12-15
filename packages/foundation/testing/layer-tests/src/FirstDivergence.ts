/**
 * Comparing ordered observations from two independent runs of a service contract.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as Num from "effect/Number"
import * as O from "effect/Option"

type Observation = { readonly operation: string; readonly observed: unknown }

/**
 * Returns the first operation where the two runs differ, with both observations and a one-based position.
 *
 * **When to use**
 *
 * Run a service scenario with each layer in a fresh scope. Capture its return value or typed error, a read
 * of the stored state and the visible side effects after each operation. Check the expected behavior separately
 * so a defect shared by both implementations still fails the test.
 *
 * **Details**
 *
 * Operation names and values use Effect equality. A missing operation on either side appears as None.
 * Record immutable observations so a later write cannot change an earlier result.
 *
 * **Example** (Locating an extra write)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { firstDivergence } from "@beep/layer-tests/FirstDivergence"
 *
 * const read = { operation: "read", observed: 0 }
 * const difference = firstDivergence({
 *   expected: [read, { operation: "write", observed: 1 }],
 *   actual: [read, { operation: "write", observed: 2 }]
 * })
 * O.map(difference, (entry) => entry.position)
 * // => O.some(2)
 * ```
 *
 * @category combinators
 */
export const firstDivergence = (runs: {
  readonly expected: A.NonEmptyReadonlyArray<Observation>
  readonly actual: A.NonEmptyReadonlyArray<Observation>
}): O.Option<{
  readonly position: number
  readonly expected: O.Option<Observation>
  readonly actual: O.Option<Observation>
}> =>
  A.findFirst(
    A.makeBy(Num.max(runs.expected.length, runs.actual.length), (index) => ({
      position: index + 1,
      expected: A.get(runs.expected, index),
      actual: A.get(runs.actual, index)
    })),
    (pair) => !Eq.equals(pair.expected, pair.actual)
  )
