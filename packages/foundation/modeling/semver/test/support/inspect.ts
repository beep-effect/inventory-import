/**
 * Reads a value's custom Node inspection output in this package's tests.
 *
 * @packageDocumentation
 */

import { assert } from "@effect/vitest"
import * as P from "effect/Predicate"

/**
 * Calls the value's `nodejs.util.inspect.custom` method, failing the test when it has none.
 *
 * @category utilities
 */
export const inspect = (value: unknown): unknown => {
  const key = Symbol.for("nodejs.util.inspect.custom")
  if (P.hasProperty(value, key) && P.isFunction(value[key])) return value[key].call(value)
  return assert.fail("Expected a custom inspection method")
}
