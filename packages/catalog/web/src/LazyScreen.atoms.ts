/**
 * A screen whose code is its own chunk, fetched when it is first drawn, through `loadChunk`: while it is on its way the
 * nearest `Suspense` shows its fallback, as `React.lazy` does, and when the browser could not fetch it (a deploy
 * replaced it) the screen's place shows `NewerVersion` instead of a blank page. The one thing a reader must not break:
 * a chunk that did not load is said, with a Reload button, and the page never reloads by itself (decision
 * "lazy-screen-missing-chunk" in `explorations/observability/decisions/`).
 *
 * It lives in this package because it may import both `@inventory/client` (the words, `loadChunk`) and
 * `@inventory/ui` (the alert); the app's pages take it from here. The filters inside the kit and the review
 * package's phone drawer cannot, and stay `React.lazy`.
 *
 * @packageDocumentation
 */

import { useAtomSuspense } from "@effect/atom-react"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import { pageRuntime } from "@beep/browser/PageRuntime.runtime"

import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"

import { NewerVersion } from "./Catalog/NewerVersion.component.tsx"

/**
 * The screen `screen` loads, drawn with its props once its code is here, or `NewerVersion` where it did not load.
 *
 * @example
 * const MatchStep = lazyScreen(loadChunk(() => import("./MatchStep.screen.tsx")).pipe(Effect.map((m) => m.MatchStep)))
 */
export const lazyScreen = <P extends object>(
  screen: Effect.Effect<React.ComponentType<P>, ChunkNotLoaded>
): React.FunctionComponent<P> => {
  // Fetched once, when first drawn, and kept: a chunk that did not load stays so until the person reloads.
  const runtime = Effect.suspend(() => pageRuntime().contextEffect).pipe(Layer.effectContext, Atom.runtime)
  const loaded = runtime
    .atom(
      screen.pipe(
        Effect.tapError((unloaded) => Effect.logWarning("A screen's code did not load", Cause.fail(unloaded)))
      )
    )
    .pipe(Atom.keepAlive)
  return function LazyScreen(props: P) {
    const result = useAtomSuspense(loaded, { includeFailure: true })
    return AsyncResult.isSuccess(result)
      ? React.createElement(result.value, props)
      : // In the page's own gutter: the alert stands where a whole screen would, which brings its own.
        React.createElement("div", { className: "p-4 sm:p-9" }, React.createElement(NewerVersion))
  }
}
