/**
 * The words a failed run gave, for a test that checks what a command says when it refuses.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

/** The message of the error `effect` failed with; a run that succeeds fails the test with its value. */
export const failureMessage = <A, R>(effect: Effect.Effect<A, { readonly message: string }, R>) =>
  effect.pipe(
    Effect.flip,
    Effect.map((error) => error.message)
  )
