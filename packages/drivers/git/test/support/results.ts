/**
 * The success and failure readers of this package's `Result` and `Effect` tests.
 *
 * @packageDocumentation
 */

import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

/**
 * The success of a result, failing the test when the result is a failure.
 *
 * @category accessors
 */
export const ok = <A, E>(result: Result.Result<A, E>): A => {
  assertSuccess(result, result.pipe(Result.getSuccess, O.getOrThrow))
  return result.success
}

/**
 * The failure of a result, failing the test when the result is a success.
 *
 * @category accessors
 */
export const refused = <A, E>(result: Result.Result<A, E>): E => {
  assertFailure(result, result.pipe(Result.getFailure, O.getOrThrow))
  return result.failure
}

/**
 * The failure a program ends in; a success is a defect that fails the test, since the case expects a failure.
 *
 * @category accessors
 */
export const failureOf = <A, E, R>(program: Effect.Effect<A, E, R>): Effect.Effect<E, never, R> =>
  program.pipe(Effect.flip, Effect.orDie)
