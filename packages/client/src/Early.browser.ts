/**
 * Requests started before the code that will read them needs them. The first screen's data can be asked for the
 * moment someone is known to be signed in, by its address, and the API client takes the answer when it asks for that
 * address itself (`takeEarly`, in Api.runtime.ts). Nothing here reads an answer: the client decodes it through the contract,
 * as it does every other. A plain list: a page starts three or four of these.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as HttpClientError from "effect/http/HttpClientError"

import { pageRuntime } from "@beep/browser/PageRuntime"
import { browserZoneHeaders } from "@beep/locale/ReaderRequest"

import { request } from "./Http.browser.ts"

/** An early GET on its way: the fiber that sends it, joined by whoever takes the answer. */
type Started = { readonly path: string; readonly response: Fiber.Fiber<Response, HttpClientError.HttpClientError> }

let started: ReadonlyArray<Started> = []

/**
 * Starts a GET of `path` (an address on this origin) now, unless one is already on its way. On the page's runtime:
 * the empty one until the app installs its own, which is after the first of these is sent.
 *
 * @category programs
 */
export const early = (path: string): void => {
  if (A.some(started, (entry) => entry.path === path)) return
  started = [
    ...started,
    {
      path,
      response: pageRuntime().runFork(request(path, { credentials: "same-origin", headers: browserZoneHeaders(false) }))
    }
  ]
}

/** Aborts a pending request or cancels the native body after the HTTP client has handed it over. */
const discard = (response: Started["response"]): Effect.Effect<void> =>
  Fiber.interrupt(response).pipe(
    Effect.andThen(Fiber.await(response)),
    Effect.flatMap((exit) =>
      Exit.isSuccess(exit)
        ? O.match(O.fromNullishOr(exit.value.body), {
            onNone: () => Effect.void,
            onSome: (body) =>
              Effect.tryPromise({ try: () => body.cancel(), catch: (cause) => new Cause.UnknownError(cause) }).pipe(
                Effect.catch(() => Effect.logDebug("Could not cancel the early response body"))
              )
          })
        : Cause.hasInterruptsOnly(exit.cause)
          ? Effect.void
          : Effect.logDebug("Discarded a failed early request").pipe(
              Effect.annotateLogs(
                "error.type",
                exit.cause.pipe(
                  Cause.findErrorOption,
                  O.match({
                    onNone: () => "Defect",
                    onSome: (error) =>
                      error.reason instanceof HttpClientError.TransportError ? "TransportError" : "HttpClientError"
                  })
                )
              )
            )
    )
  )

/**
 * The answer of an early GET of `path`, once; none when none was started, and the client asks itself.
 *
 * @category programs
 */
export const takeEarly = (path: string): O.Option<Effect.Effect<Response, HttpClientError.HttpClientError>> =>
  O.map(
    A.findFirst(started, (entry) => entry.path === path),
    (found) => {
      started = A.filter(started, (entry) => entry !== found)
      return Fiber.join(found.response).pipe(Effect.onInterrupt(() => discard(found.response)))
    }
  )

/**
 * Drops every answer not taken yet: the session says nobody is signed in, so they were asked for the wrong person.
 *
 * @category programs
 */
export const forgetEarly = (): void => {
  const abandoned = started
  started = []
  for (const entry of abandoned) pageRuntime().runFork(discard(entry.response))
}
