/**
 * The app's test registry uses the clock and scheduler of the test that opened it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { onTestClock } from "@inventory/client/TestWorld"

import type { rootRegistry } from "../../../src/web/Runtime/Page.runtime.ts"

/** Opens the app's registry with the test's clock and disposes it when the test's scope closes. */
export const openRoot = <R>(options: { readonly rootRegistry: typeof rootRegistry; readonly api: Layer.Layer<R> }) =>
  Effect.acquireRelease(
    options.api.pipe(
      onTestClock,
      Effect.map((api) => options.rootRegistry({ api }))
    ),
    disposeRoot
  )

/** Disposes a registry made by the app at module load. */
export const disposeRoot = (registry: AtomRegistry.AtomRegistry): Effect.Effect<void> =>
  Effect.sync(() => registry.dispose())

/** Lets the page's own work go on, turn by turn, until `done` holds: no real wait. */
export const until = (done: () => boolean): Effect.Effect<void> => Effect.repeat(Effect.yieldNow, { until: done })

/** Gives atom work and the page's promises their turns on the scheduler, with the clock standing still. */
export const settle = Effect.replicateEffect(Effect.yieldNow, 10, { discard: true })
