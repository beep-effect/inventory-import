/**
 * Builds the browser runtime and provides its services to the page's atoms.
 * The one thing a reader must not break: the atoms and background work share the same runtime and clients.
 *
 * **Details**
 *
 * This module is in the first download and the clients are not: the API's contract and the catalog's domain are most
 * of the app's own code, and the sign-in screen needs neither. The runtime asks for them (`Clients.layer.ts`) as it is
 * built, when the page's first work runs on it, so they arrive while the first screen is drawn. Whatever runs on the
 * runtime, or reads an atom of the API, waits until they have.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"

import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { Invariant } from "@inventory/kernel/Invariant"

import { devToolsLayer } from "@/Telemetry/DevTools.layer"
import { browserTelemetry } from "@/Telemetry/Telemetry.layer"

// The clients' code, fetched when the runtime is built: one `import()`, so asking twice fetches once.
const clientsCode = loadChunk(() => import("./Clients.layer.ts"))

// The person meets a chunk that did not load through `ready`, in its own words ("A newer version is out"). The
// runtime's layer cannot fail, so here the same failure is a defect, named: every run on the runtime dies with it.
const clients = clientsCode.pipe(
  Effect.map((module) => module.clients),
  Effect.catchTag("ChunkNotLoaded", () =>
    Effect.die(Invariant.make({ message: "the runtime's clients did not load" }))
  ),
  Layer.unwrap
)

/**
 * Shares one browser runtime across the API client, model member clients and catalog screens. Reading a file,
 * restoring progress and canceling an operation all use that runtime. In development, enabling
 * `VITE_EFFECT_DEVTOOLS` connects DevTools once for all of them.
 *
 * @category constants
 */
export const appRuntime = ManagedRuntime.make(
  Layer.mergeAll(clients, devToolsLayer).pipe(Layer.provideMerge(browserTelemetry))
)

/**
 * The runtime with its clients in it: done once their code has loaded and the runtime is built, failed with
 * `ChunkNotLoaded` when that code did not load. The workspace is drawn after it, so what a screen runs on the runtime
 * at once (`runSync`) finds it built.
 *
 * @category programs
 */
export const ready: Effect.Effect<void, ChunkNotLoaded> = clientsCode.pipe(
  Effect.andThen(appRuntime.contextEffect),
  Effect.asVoid
)

// One runtime under hot reload (development only; a production build has no `import.meta.hot`): when Vite runs this
// module again after an edit, the runtime it replaces is disposed first, so its DevTools socket and its model
// WebSocket close instead of living on beside the new ones.
const hot = O.fromUndefinedOr(import.meta.hot)
if (O.isSome(hot))
  hot.value.dispose(() => {
    Effect.runForkWith(Context.empty())(appRuntime.disposeEffect)
  })

/**
 * The same runtime's services as a layer, for the atom registry (`provideApi` from `@inventory/client/Api.runtime`): the atoms
 * call the API through this one client, so there is one connection to DevTools and one set of traces.
 *
 * @category layers
 */
export const appLayer = Layer.effectContext(appRuntime.contextEffect)
