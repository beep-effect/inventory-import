/**
 * Fetch stand-ins for Better Auth's client. Tests control the reply or wait for the request to abort.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

/** The fetch Better Auth's client calls; `sent` hears the signal of each request, none when it was sent without one. */
export const unansweredFetch =
  (fixture: { readonly sent: (signal: O.Option<AbortSignal>) => void }): typeof fetch =>
  (_input, init) => {
    const signal = O.fromNullishOr(init?.signal)
    return Effect.runPromise(
      Effect.sync(() => fixture.sent(signal)).pipe(Effect.andThen(Effect.never)),
      O.match(signal, { onNone: () => ({}), onSome: (given) => ({ signal: given }) })
    )
  }

/** Run the test's reply at the same fetch boundary the browser client uses. */
export const replyingFetch =
  (reply: (request: Request) => Effect.Effect<Response>): typeof fetch =>
  (input, init) =>
    Effect.runPromise(reply(new Request(input, init)))
