/**
 * Where Playwright calls in and awaits: the route handlers of a browser context, each run as the Effect it was given.
 *
 * **Details**
 *
 * Playwright holds an intercepted request, or a routed WebSocket, until the Promise its handler returns settles, and a
 * WebSocket route left unconnected when that Promise settles is opened without a server. So each handler runs its
 * Effect as that Promise, on the services the route was installed with.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { BrowserContext, Route, WebSocketRoute } from "playwright-core"

/**
 * Route every request of a context through an Effect, and give back the Effect that removes the route again as
 * `unroute`.
 *
 * **Details**
 *
 * The handler must settle the route itself (fulfil, abort or fall back) and must not fail: Playwright releases the
 * request only once both the route is settled and the handler's run has ended.
 *
 * @category programs
 */
export const routeRequests = Effect.fn("Map.routeRequests")(function* <R>(input: {
  readonly context: BrowserContext
  readonly handle: (route: Route) => Effect.Effect<void, never, R>
  readonly failure: string
}): Effect.fn.Return<{ readonly unroute: Effect.Effect<void, string> }, string, R> {
  const { context, handle, failure } = input
  const services = yield* Effect.context<R>()
  const run = Effect.runPromiseWith(services)
  const handler: (route: Route) => Promise<void> = (route) => run(handle(route))
  yield* Effect.tryPromise({ try: () => context.route("**/*", handler), catch: () => failure })
  return { unroute: Effect.tryPromise({ try: () => context.unroute("**/*", handler), catch: () => failure }) }
})

/**
 * Route every WebSocket a context opens through an Effect, which connects it to its server or closes it.
 *
 * **Details**
 *
 * The handler must not fail. A socket the handler has not connected when its run ends is opened by Playwright with no
 * server behind it.
 *
 * @category programs
 */
export const routeWebSockets = Effect.fn("Map.routeWebSockets")(function* <R>(input: {
  readonly context: BrowserContext
  readonly handle: (socket: WebSocketRoute) => Effect.Effect<void, never, R>
  readonly failure: string
}): Effect.fn.Return<void, string, R> {
  const { context, handle, failure } = input
  const services = yield* Effect.context<R>()
  const run = Effect.runPromiseWith(services)
  const handler: (socket: WebSocketRoute) => Promise<void> = (socket) => run(handle(socket))
  yield* Effect.tryPromise({ try: () => context.routeWebSocket("**/*", handler), catch: () => failure })
})
