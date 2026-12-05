/**
 * Where Playwright calls in and awaits: the WebSocket route handlers of a browser context, each run as the Effect it
 * was given.
 *
 * **Details**
 *
 * Playwright holds a routed WebSocket until the Promise its handler returns settles, and a WebSocket route left
 * unconnected when that Promise settles is opened without a server. So each handler runs its Effect as that Promise,
 * on the services the route was installed with. Requests are held by the browser-wide guard, not by a route.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { BrowserContext, WebSocketRoute } from "playwright-core"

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
