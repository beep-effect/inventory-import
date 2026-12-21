/**
 * Browser HTTP for model calls and for code that wants the browser's own response. The one thing a reader must not
 * break: model calls must surface a proxy's HTTP status so retry and error handling can use it.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { Invariant } from "@inventory/kernel/Invariant"

import { serverAnswered } from "./Connection.browser.ts"

/**
 * Cancels a native response body nobody will read, so the browser frees its connection; a cancel that fails is logged
 * at debug level under `failed` and otherwise ignored.
 *
 * @category programs
 */
export const cancelBody =
  (failed: string) =>
  (body: ReadableStream): Effect.Effect<void> =>
    Effect.tryPromise({ try: () => body.cancel(), catch: (cause) => new Cause.UnknownError(cause) }).pipe(
      Effect.catch(() => Effect.logDebug(failed))
    )

/** The browser's fetch client, built once: what `request` sends with. */
const fetchRuntime = ManagedRuntime.make(FetchHttpClient.layer)

/**
 * The browser's HTTP client for a model's protocol (`@alchemy.run/domain`'s `protocolWebSocket` or `protocolHttp`),
 * which the app gives the client layer of every model it mounts. The library sends a call's request with no check of
 * its status in `makeHttpExchange`, and its
 * server answers every call it handles with 200; so an answer with another status is the edge's or a proxy's (a
 * deploy's 503, a 502, a rate limit's 429), and here it fails as that status. Without this it fails as "Received
 * empty HTTP response from RPC server", which `isTransient` cannot ask again and `sayError` says as an unreadable
 * answer.
 *
 * @category layers
 */
export const modelHttpClient: Layer.Layer<HttpClient.HttpClient> = HttpClient.HttpClient.pipe(
  Effect.service,
  Effect.map(
    HttpClient.transformResponse(
      Effect.flatMap((response) =>
        // Keep field paths on a validation refusal even through the RPC transport's HTTP error wrapper.
        response.status === 400 &&
        O.exists(Headers.get(response.headers, "content-type"), Str.startsWith("application/problem+json"))
          ? HttpClientResponse.schemaBodyJson(HttpApiError.BadRequestProblem)(response).pipe(
              Effect.matchEffect({
                onFailure: () => HttpClientResponse.filterStatusOk(response),
                onSuccess: (cause) =>
                  Effect.fail(
                    new HttpClientError.HttpClientError({
                      reason: new HttpClientError.StatusCodeError({ request: response.request, response, cause })
                    })
                  )
              })
            )
          : HttpClientResponse.filterStatusOk(response).pipe(
              Effect.tapError(() =>
                HttpClientResponse.toWeb(response).pipe(
                  O.flatMap((native) => O.fromNullOr(native.body)),
                  O.match({
                    onNone: () => Effect.void,
                    onSome: cancelBody("Could not cancel the rejected model response body")
                  })
                )
              )
            )
      )
    )
  ),
  Layer.effect(HttpClient.HttpClient),
  Layer.provide(FetchHttpClient.layer)
)

/**
 * What a request that could not be made is named by in its error: the address as given (a bare address is a GET, as
 * fetch reads it), or the given `Request` itself. Its error carries no part of the browser's own message to the
 * person: `sayError` says it as an answer it cannot read.
 */
const givenRequest = (input: RequestInfo | URL): HttpClientRequest.HttpClientRequest =>
  P.isString(input)
    ? HttpClientRequest.get(input)
    : "href" in input
      ? HttpClientRequest.get(input.href)
      : HttpClientRequest.fromWeb(input)

/** Fails as the transport's error once the caller aborts its own signal, as fetch would; never ends otherwise. */
const abortedByCaller = (native: Request): Effect.Effect<never, HttpClientError.HttpClientError> =>
  Effect.callback<never, HttpClientError.HttpClientError>((resume) => {
    const abort = (): void =>
      resume(
        Effect.fail(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.TransportError({
              request: HttpClientRequest.fromWeb(native),
              cause: native.signal.reason,
              description: "The caller aborted the request"
            })
          })
        )
      )
    if (native.signal.aborted) return abort()
    native.signal.addEventListener("abort", abort, { once: true })
    return Effect.sync(() => native.signal.removeEventListener("abort", abort))
  })

/**
 * One request of the browser's own fetch, as an Effect: the answer keeps its native body, the fetch options are
 * passed on, and its status tells the connection's atoms the server answered. Nothing is sent until it runs;
 * interrupting it, or aborting the caller's own signal, aborts the request. A failure is the transport's error itself,
 * as fetch's rejection was, or a request the browser could not make from what it was given.
 *
 * @category programs
 */
export const request: {
  /**
   * Data-first. Reading the response body.
   *
   * **Example** (Reading the response body)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { request } from "@inventory/client/Http.browser"
   *
   * const address = new URL("data:text/plain,receipt")
   *
   * const response = await Effect.runPromise(request(address, {}))
   * await response.text() // => "receipt"
   * ```
   */
  (input: RequestInfo | URL, init?: RequestInit): Effect.Effect<Response, HttpClientError.HttpClientError>
  /**
   * Data-last. Reusing GET options on a request.
   *
   * **Example** (Reusing GET options on a request)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { request } from "@inventory/client/Http.browser"
   *
   * const address = new URL("data:text/plain,receipt")
   *
   * const response = await Effect.runPromise(request({ method: "GET" })(address))
   * response.status // => 200
   * ```
   */
  (init?: RequestInit): (input: RequestInfo | URL) => Effect.Effect<Response, HttpClientError.HttpClientError>
} = dual(
  // Request and URL can come from another window, so distinguish them from RequestInit by their URL property.
  (args) => args.length > 1 || P.isString(args[0]) || P.hasProperty(args[0], "url") || P.hasProperty(args[0], "href"),
  (input: RequestInfo | URL, init?: RequestInit): Effect.Effect<Response, HttpClientError.HttpClientError> =>
    // An address the browser cannot read fails as an invalid URL, options it refuses (a GET with a body, an unknown
    // mode) as a request that could not be encoded: neither is a defect.
    Effect.try({
      try: () => (P.isString(input) ? new URL(input, globalThis.location.href) : input),
      catch: (cause) =>
        new HttpClientError.HttpClientError({
          reason: new HttpClientError.InvalidUrlError({
            request: givenRequest(input),
            cause,
            description: "The browser could not read the request's address"
          })
        })
    }).pipe(
      Effect.flatMap((address) =>
        Effect.try({
          try: () => new Request(address, init),
          catch: (cause) =>
            new HttpClientError.HttpClientError({
              reason: new HttpClientError.EncodeError({
                request: givenRequest(input),
                cause,
                description: "The browser refused the request's options"
              })
            })
        })
      ),
      Effect.flatMap((native) => {
        const web = HttpClientRequest.fromWeb(native)
        // fromWeb represents a Request body as a stream. Preserve a caller's text body so Chromium can
        // post JSON and form data to a same-origin HTTP/1.1 site without requiring a streaming upload.
        const outgoing = P.isString(init?.body)
          ? HttpClientRequest.setBody(web, HttpBody.raw(init.body)).pipe(HttpClientRequest.setHeaders(native.headers))
          : web
        const sent = HttpClient.execute(outgoing).pipe(
          Effect.tap((response) => Effect.sync(() => serverAnswered(response.status))),
          Effect.flatMap((response) =>
            response.pipe(
              HttpClientResponse.toWeb,
              O.match({
                onNone: () =>
                  Effect.die(
                    Invariant.make({ message: "The fetch client returned a response without its native body" })
                  ),
                onSome: Effect.succeed
              })
            )
          ),
          Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
          // FetchHttpClient gives fetch its own signal over the caller's: the caller's aborting ends the race, which
          // interrupts the send, which aborts fetch's.
          (sending) => Effect.raceFirst(sending, abortedByCaller(native))
        )
        return O.match(O.fromUndefinedOr(init), {
          onNone: () => sent,
          onSome: (init) => sent.pipe(Effect.provideService(FetchHttpClient.RequestInit, init))
        }).pipe((sending) =>
          Effect.flatMap(fetchRuntime.contextEffect, (context) => Effect.provideContext(sending, context))
        )
      })
    )
)
