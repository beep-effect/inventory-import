/**
 * What a synchronous engine call throws, read as a value, so a test asserts on it without a try statement.
 *
 * @packageDocumentation
 */

import { assert } from "@effect/vitest"
import { identity } from "effect/Function"
import * as Result from "effect/Result"

import { GuardExceeded, rethrowForeign } from "../../src/internal/limits.ts"

/**
 * The value a call throws; the test fails when the call returns.
 *
 * @category testing
 */
export const thrownBy = (fn: () => unknown): unknown =>
  Result.match(Result.try({ try: fn, catch: identity }), {
    onFailure: identity,
    onSuccess: () => assert.fail("expected a throw")
  })

/**
 * The reason of the guard a call throws; anything else it throws is raised again, and the test fails when it returns.
 *
 * @category testing
 */
export const reasonOf = (fn: () => unknown): string => {
  const thrown = thrownBy(fn)
  return GuardExceeded.is(thrown) ? thrown.reason : rethrowForeign(thrown)
}
