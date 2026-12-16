/**
 * Cloudflare's Website fetch entry. The first request loads the app and its bindings.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"

import { unanswered } from "./ApiResponse.rules.ts"
import type { Served } from "./App.layer.ts"

/**
 * Starts one build for all waiting requests and keeps its handler for this isolate.
 *
 * @category constructors
 */
export const makeFetch = <E>(build: Effect.Effect<Served["serve"], E>) => {
  const startup = Effect.yieldNow.pipe(
    Effect.andThen(build),
    Effect.tap((handler) =>
      Effect.sync(() => {
        load = () => Effect.succeed(handler)
      })
    ),
    Effect.onError(() =>
      Effect.sync(() => {
        load = start
      })
    )
  )
  const start = (context?: Pick<ExecutionContext, "waitUntil">): Effect.Effect<Served["serve"], E> => {
    // The yield lets us publish the pending build before it can finish, including on immediate failure.
    const pending = Effect.runPromiseExit(startup)
    const ready = Effect.promise(() => pending).pipe(Effect.flatten)
    // A disconnected first caller must not strand every later request on its startup promise.
    context?.waitUntil(Effect.runPromiseExit(ready))
    load = () => ready
    return ready
  }
  let load = start

  return (request: Request, _env?: Env, context?: Pick<ExecutionContext, "waitUntil">) =>
    Effect.runPromise(
      load(context).pipe(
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

/**
 * Handles the API requests Cloudflare sends to the Website Worker.
 *
 * @category constants
 */
export default { fetch: makeFetch(build()) } satisfies ExportedHandler<Env>
