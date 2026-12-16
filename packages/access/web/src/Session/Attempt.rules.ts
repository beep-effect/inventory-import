/**
 * A form that tries an action until the action succeeds. The action's result is still Initial before the first try
 * and a Failure after a refused one; both states draw the same form, so React keeps what the person typed when a try
 * fails.
 *
 * @packageDocumentation
 */

import * as AsyncResult from "effect/reactivity/AsyncResult"

/**
 * Draw an action's result as the form that tries it, until it succeeds: Initial and Failure both give `onAttempt`,
 * with `failed` set on a Failure and `waiting` set while a try runs, and Success gives `onSuccess`.
 *
 * @category combinators
 */
export const matchAttempt = <A, E, X, Y>(input: {
  readonly result: AsyncResult.AsyncResult<A, E>
  readonly onAttempt: (attempt: { readonly failed: boolean; readonly waiting: boolean }) => X
  readonly onSuccess: (success: AsyncResult.Success<A, E>) => Y
}): X | Y =>
  AsyncResult.match(input.result, {
    onInitial: (initial) => input.onAttempt({ failed: false, waiting: initial.waiting }),
    onFailure: (failure) => input.onAttempt({ failed: true, waiting: failure.waiting }),
    onSuccess: input.onSuccess
  })
