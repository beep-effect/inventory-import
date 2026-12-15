/**
 * Hands a test a value its type forbids, so the test can prove that a runtime check rejects it.
 *
 * @packageDocumentation
 */

import { assert } from "@effect/vitest"
import * as P from "effect/Predicate"

const assumeTyped = <T>(value: unknown): value is T => P.isNotUndefined(value) || P.isUndefined(value)

/**
 * Returns `value` typed as `T`, so a test can pass deliberately ill-typed data to a runtime boundary.
 *
 * **When to use**
 *
 * Only in a test that proves a decoder or a guard refuses a value the compiler would never let through.
 *
 * **Example** (Handing a decoder a number where it expects a string)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { deliberatelyInvalid } from "@beep/schema-tests/DeliberatelyInvalid"
 *
 * S.is(S.String)(deliberatelyInvalid<string>(42)) // => false
 * ```
 *
 * @category converting
 */
export const deliberatelyInvalid = <T>(value: unknown): T => {
  if (assumeTyped<T>(value)) {
    return value
  }
  return assert.fail("unreachable")
}
