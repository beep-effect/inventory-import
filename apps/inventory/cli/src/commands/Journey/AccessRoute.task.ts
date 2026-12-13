/**
 * The route that passes a pull request's preview: every request the journey's pages send to the preview's own address
 * goes on with the Cloudflare Access token's two headers, and no other host sees them. Playwright calls the route's
 * handler and holds the request until the Promise it returns settles, so this module is where the journeys hand
 * Playwright one (a `promiseEntryPoints` entry of `laws promises`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { BrowserContext, Route } from "playwright-core"

import { StepThrew } from "./Journey.errors.ts"

/**
 * The route installed on `pages` for requests to `origin`, each sent on with `headers` added. A request that cannot be
 * sent on is logged as a warning: the page that asked for it then fails its own step.
 *
 * @category programs
 */
export const accessRoute = Effect.fn("journey.accessRoute")(function* (input: {
  readonly pages: BrowserContext
  readonly origin: string
  readonly headers: Readonly<Record<string, string>>
}): Effect.fn.Return<void, StepThrew> {
  const { headers } = input
  const services = yield* Effect.context<never>()
  const run = Effect.runPromiseWith(services)
  const forward: (route: Route) => Promise<void> = (route) =>
    run(
      Effect.tryPromise({
        try: () => route.continue({ headers: { ...route.request().headers(), ...headers } }),
        catch: StepThrew.fromCause
      }).pipe(
        Effect.ignore({ log: "Warn", message: "a request to the preview could not be sent on with its Access token" })
      )
    )
  yield* Effect.tryPromise({
    try: () => input.pages.route((url) => url.origin === input.origin, forward),
    catch: StepThrew.fromCause
  })
})
