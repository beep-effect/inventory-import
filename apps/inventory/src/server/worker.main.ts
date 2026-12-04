/**
 * Cloudflare entry for the inventory website. The first API request loads the router.
 *
 * @packageDocumentation
 */

import { env, waitUntil } from "cloudflare:workers"

import * as Effect from "effect/Effect"

const platform = {
  env,
  waitUntil,
  afterAnswer: (work: Effect.Effect<void>) => Effect.sync(() => work.pipe(Effect.runPromise, waitUntil))
}

const site = Effect.map(
  Effect.promise(() => import("./Website.runtime.ts")),
  ({ website }) => website(platform)
)

/** Serves API requests and hands pending work to the Worker after each response. */
export default {
  fetch: (request) => Effect.runPromise(Effect.flatMap(site, ({ serve }) => serve(request)))
} satisfies ExportedHandler<Env>
