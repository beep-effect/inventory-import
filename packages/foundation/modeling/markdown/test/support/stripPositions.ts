/**
 * Strip `position` fields recursively from mdast-shaped values in property tests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

/**
 * Return a structural copy of a node or array with all `position` properties removed.
 *
 * @category converting
 */
export const withoutPositions = (value: unknown): unknown => {
  if (A.isArray(value)) return A.map(value, withoutPositions)
  if (P.isObject(value))
    return R.map(
      R.filter(value, (_, key) => key !== "position"),
      withoutPositions
    )
  return value
}
