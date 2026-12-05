/**
 * The code of a screen that is its own chunk, fetched through `loadChunk` when it is first drawn (`LazyScreen`). The
 * one thing a reader must not break: a chunk that did not load stays so until the person reloads, and the page never
 * reloads by itself (decision "lazy-screen-missing-chunk" in `explorations/observability/decisions/`).
 *
 * **Details**
 *
 * It imports nothing of this package: the app's first download draws a `LazyScreen`, and must not bring the
 * catalog's code with it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

import { pageRuntime } from "@beep/browser/PageRuntime"
import { perKey } from "@beep/browser/PerKey"

import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"

/**
 * The screen `screen` loads, fetched once, when first drawn, and kept. It is keyed by the Effect itself, so each
 * screen is declared once at the top of its module and handed to `LazyScreen` by that name.
 *
 * **Example** (Sharing the load between readers of the same screen)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { screenOf } from "@inventory/catalog-web/Catalog/LazyScreen.atoms"
 *
 * const load = Effect.succeed(() => null)
 * screenOf(load) === screenOf(load)
 * // => true
 * ```
 *
 * @category constructors
 */
export const screenOf = perKey(<P>(screen: Effect.Effect<React.ComponentType<P>, ChunkNotLoaded>) =>
  Effect.suspend(() => pageRuntime().contextEffect)
    .pipe(Layer.effectContext, Atom.runtime)
    .atom(
      screen.pipe(
        Effect.tapError(() =>
          Effect.logWarning("A screen's code did not load").pipe(Effect.annotateLogs("error.type", "ChunkNotLoaded"))
        )
      )
    )
    .pipe(Atom.keepAlive)
)
