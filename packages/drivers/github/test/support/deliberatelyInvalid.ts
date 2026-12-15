/**
 * Hands a test a value its type forbids, so the test can prove that a runtime check rejects it.
 *
 * @packageDocumentation
 */

import { assert } from "@effect/vitest"
import * as P from "effect/Predicate"

const assumeTyped = <T>(value: unknown): value is T => P.isNotUndefined(value) || P.isUndefined(value)

/**
 * Return `value` typed as `T` so a test can pass deliberately ill-typed data to a runtime boundary.
 *
 * @category constructors
 */
export const deliberatelyInvalid = <T>(value: unknown): T => {
  if (assumeTyped<T>(value)) {
    return value
  }
  return assert.fail("unreachable")
}
