/**
 * The app's test registry uses the clock and scheduler of the test that opened it.
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Scheduler from "effect/Scheduler"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { rootRegistry } from "../../../src/web/Runtime/Page.runtime.ts"

/** The clock and scheduler that `it.effect` gave the test fiber. */
export const testTime = Effect.map(Effect.context<never>(), (services) =>
  Layer.mergeAll(
    services.pipe(Context.get(Clock.Clock), Layer.succeed(Clock.Clock)),
    services.pipe(Context.get(Scheduler.Scheduler), Layer.succeed(Scheduler.Scheduler))
  )
)

/** Opens the app's registry with the test's clock and disposes it when the test's scope closes. */
export const openRoot = <R>(options: { readonly rootRegistry: typeof rootRegistry; readonly api: Layer.Layer<R> }) =>
  Effect.acquireRelease(
    Effect.map(testTime, (time) => options.rootRegistry({ api: Layer.merge(options.api, time) })),
    disposeRoot
  )

/** Disposes a registry made by the app at module load. */
export const disposeRoot = (registry: AtomRegistry.AtomRegistry): Effect.Effect<void> =>
  Effect.sync(() => registry.dispose())

/** Lets the page's own work go on, turn by turn, until `done` holds: no real wait. */
export const until = (done: () => boolean): Effect.Effect<void> => Effect.repeat(Effect.yieldNow, { until: done })

/** Gives atom work and the page's promises their turns on the scheduler, with the clock standing still. */
export const settle = Effect.replicateEffect(Effect.yieldNow, 10, { discard: true })
