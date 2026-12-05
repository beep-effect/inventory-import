/**
 * Cloudflare's Website fetch entry. The first request loads the app and its bindings.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"

import { unanswered } from "./ApiResponse.rules.ts"
import type { Served } from "./App.layer.ts"
import { turnstileFrame } from "./TurnstileFrame.rules.ts"

/**
 * Starts one build for all waiting requests and keeps its handler for this isolate.
 *
 * @category constructors
 */
export const makeFetch = <E>(build: Effect.Effect<Served["serve"], E>) => {
  const startup = Effect.yieldNow.pipe(
    Effect.andThen(build),
    Effect.onError(() =>
      Effect.sync(() => {
        load = start
      })
    )
  )
  const start = (): Effect.Effect<Served["serve"], E> => {
    // The yield lets us publish the pending build before it can finish, including on immediate failure.
    const pending = Effect.runPromiseExit(startup)
    const ready = Effect.promise(() => pending).pipe(Effect.flatten)
    load = () => ready
    return ready
  }
  let load = start

  return (request: Request) =>
    Effect.runPromise(
      load().pipe(
        Effect.flatMap((handler) => handler(request)),
        Effect.catchCause(unanswered)
      )
    )
}

const backgroundTasks =
  (defer: (pending: Promise<void>) => void) =>
  (work: Effect.Effect<void>): void =>
    defer(Effect.runPromise(work))

const build = Effect.fnUntraced(function* (): Effect.fn.Return<Served["serve"], Config.ConfigError> {
  const { afterResponse, makeWorkerApp } = yield* Effect.promise(() => import("./WorkerApp.layer.ts"))
  const app = makeWorkerApp(backgroundTasks(afterResponse))
  yield* app.ready.pipe(Effect.onError(() => app.dispose))
  return app.serve
})

const serve = makeFetch(build())

/**
 * Handles the API requests Cloudflare sends to the Website Worker.
 *
 * @category constants
 */
export default {
  fetch: (request, bindings) =>
    new URL(request.url).pathname === "/api/sign-in-challenge"
      ? turnstileFrame(request, bindings.AUTH_TURNSTILE_SITE_KEY)
      : serve(request)
} satisfies ExportedHandler<Env>
