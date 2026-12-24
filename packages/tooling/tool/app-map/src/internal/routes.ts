/**
 * Where Playwright calls in and awaits: the route handlers of a browser context, each run as the Effect it was given.
 *
 * **Details**
 *
 * Playwright holds intercepted requests until the route handler settles.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { BrowserContext, Route } from "playwright-core"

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
