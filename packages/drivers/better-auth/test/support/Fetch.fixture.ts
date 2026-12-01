/**
 * A fetch stand-in for Better Auth's client that never answers: it tells the test the signal it was sent, then waits
 * until that signal aborts it, as a real request to a server that has not answered yet does.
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
