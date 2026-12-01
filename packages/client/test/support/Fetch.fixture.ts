/**
 * A browser fetch stand-in that records the request (its address and options) and returns the test's native response.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"

/** The fetch function called by the browser HTTP client. */
export const makeFetch =
  (fixture: {
    readonly context: Context.Context<never>
    readonly observe: {
      (input: RequestInfo | URL): (init: RequestInit) => void
      (init: RequestInit, input: RequestInfo | URL): void
    }
    readonly response: Response
  }) =>
  (input: RequestInfo | URL, init: RequestInit): Promise<Response> =>
    Effect.runPromiseWith(fixture.context)(
      Effect.sync(() => {
        fixture.observe(init, input)
        return fixture.response
      })
    )
