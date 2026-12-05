/**
 * API response headers and the fallback response available before the app loads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"

const headers: ReadonlyArray<readonly [string, string]> = [
  ["Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"],
  ["Strict-Transport-Security", "max-age=63072000; includeSubDomains"],
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
  ["Referrer-Policy", "no-referrer"],
  ["Cross-Origin-Resource-Policy", "same-origin"],
  ["Cross-Origin-Opener-Policy", "same-origin"],
  ["Cross-Origin-Embedder-Policy", "require-corp"],
  ["Cache-Control", "no-store"]
]

/**
 * Sets the API headers on a fresh response supplied by the caller.
 *
 * @category combinators
 */
export const secure = (response: Response): Response => {
  A.forEach(headers, ([name, value]) => response.headers.set(name, value))
  return response
}

/**
 * The answer when a response could not be given its headers: a bare 500 that carries them, so nothing leaves the
 * Worker without the API's policies.
 *
 * @category constructors
 */
export const unsecuredAnswer = (): Response => secure(new Response(null, { status: 500 }))

/**
 * Logs the request failure at the edge and returns the API's empty 500 response.
 *
 * @category programs
 */
export const unanswered = (cause: Cause.Cause<unknown>): Effect.Effect<Response> =>
  Effect.logError("The app could not answer", cause).pipe(Effect.as(unsecuredAnswer()))
