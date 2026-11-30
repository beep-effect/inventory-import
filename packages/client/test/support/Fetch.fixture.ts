/**
 * A browser fetch stand-in that records the request options and returns the test's native response.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"

/** The fetch function called by the browser HTTP client. */
export const makeFetch =
  (fixture: {
    readonly context: Context.Context<never>
    readonly observe: (init: RequestInit) => void
    readonly response: Response
  }) =>
  (_input: RequestInfo | URL, init: RequestInit): Promise<Response> =>
    Effect.runPromiseWith(fixture.context)(
      Effect.sync(() => {
        fixture.observe(init)
        return fixture.response
      })
    )
