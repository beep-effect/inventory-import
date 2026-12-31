/**
 * What passes a pull request's preview: the Cloudflare Access token's two headers on every request the journey's pages
 * send, the live model's WebSocket included (a route cannot add headers to a WebSocket, and Access sets no cookie for
 * a service token), and every request and WebSocket to another host refused before it is sent, so no other host sees
 * them. Playwright calls the routes' handlers and holds each request until the Promise its handler returns settles,
 * so this module is where the journeys hand Playwright one (a `promiseEntryPoints` entry of `laws promises`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as R from "effect/Record"

import type { BrowserContext, Route, WebSocketRoute } from "playwright-core"

import { StepThrew } from "./Journey.errors.ts"

/**
 * The offline journey deliberately interrupts one asset request during preparation.
 * Playwright waits for the abort before releasing the intercepted request.
 *
 * @category programs
 */
export const missingAsset = (notice: () => void) => (route: Route) =>
  Effect.runPromise(
    Effect.tryPromise({ try: () => route.abort("failed"), catch: StepThrew.fromCause }).pipe(
      Effect.tap(() => Effect.sync(notice)),
      Effect.ignore({ log: "Warn", message: "The browser could not interrupt the asset request" })
    )
  )

/**
 * The headers set on `pages`, and the routes that refuse every other host than `origin`'s. A request refused is never
 * sent; one that could not be refused is logged as a warning.
 *
 * @category programs
 */
export const accessRoute = Effect.fn("journey.accessRoute")(function* (input: {
  readonly pages: BrowserContext
  readonly origin: string
  readonly headers: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<void, StepThrew> {
  const { pages } = input
  const socketOrigin = `wss://${new URL(input.origin).host}`
  const services = yield* Effect.context<never>()
  const run = Effect.runPromiseWith(services)
  const warned = Effect.ignore({ log: "Warn", message: "a request to another host than the preview's was not refused" })
  const refuse: (route: Route) => Promise<void> = (route) =>
    run(Effect.tryPromise({ try: () => route.abort("blockedbyclient"), catch: StepThrew.fromCause }).pipe(warned))
  const close: (socket: WebSocketRoute) => Promise<void> = (socket) =>
    run(Effect.tryPromise({ try: () => socket.close(), catch: StepThrew.fromCause }).pipe(warned))
  yield* Effect.tryPromise({
    try: () => pages.route((url) => url.origin !== input.origin, refuse),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({
    try: () => pages.routeWebSocket((url) => url.origin !== socketOrigin, close),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({ try: () => pages.setExtraHTTPHeaders(input.headers), catch: StepThrew.fromCause })
})

/**
 * Hand Playwright what a journey does with each request it intercepts. The request waits until that has ended. One the
 * page or the browser gave up in the meantime is logged as a warning.
 *
 * @category programs
 */
export const answeredBy = (answer: (route: Route) => Effect.Effect<void, StepThrew>) => (route: Route) =>
  Effect.runPromise(
    answer(route).pipe(Effect.ignore({ log: "Debug", message: "The browser gave up a request the journey held" }))
  )
