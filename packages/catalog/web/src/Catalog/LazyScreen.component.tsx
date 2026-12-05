/**
 * A screen whose code is its own chunk, fetched when it is first drawn: while it is on its way the nearest `Suspense`
 * shows its fallback, as `React.lazy` does, and when the browser could not fetch it (a deploy replaced it) the screen's
 * place shows `NewerVersion` instead of a blank page. The one thing a reader must not break: a chunk that did not load
 * is said, with a Reload button, and the page never reloads by itself (decision "lazy-screen-missing-chunk" in
 * `explorations/observability/decisions/`).
 *
 * **Details**
 *
 * It lives in this package because it may import both `@inventory/client` (the words, `loadChunk`) and
 * `@inventory/ui` (the alert); the app's pages take it from here. The filters inside the kit and the review
 * package's phone drawer cannot, and stay `React.lazy`. Where one slot draws one screen or another (the workspace's
 * pages), each `LazyScreen` there takes a `key` of its own, so a switch starts the other screen afresh.
 *
 * @packageDocumentation
 */

import { useAtomSuspense } from "@effect/atom-react"
import type * as Effect from "effect/Effect"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"

import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"

import { screenOf } from "./LazyScreen.atoms.ts"
import { NewerVersion } from "./NewerVersion.component.tsx"

/**
 * The screen to load, declared once at the top of its module, and the props it is drawn with.
 *
 * @category models
 */
export type LazyScreenProps<P> = {
  readonly screen: Effect.Effect<React.ComponentType<P>, ChunkNotLoaded>
  readonly props: P
}

/**
 * The screen `screen` loads, drawn with `props` once its code is here, or `NewerVersion` where it did not load.
 *
 * **Details**
 *
 * For the match step, map the loaded module to its MatchStep component. Supply that Effect as the screen and
 * pass the current view, table and import permission in the component props.
 *
 * @category constructors
 */
export function LazyScreen<P extends object>(props: LazyScreenProps<P>) {
  const result = useAtomSuspense(screenOf(props.screen), { includeFailure: true })
  return AsyncResult.isSuccess(result) ? (
    React.createElement(result.value, props.props)
  ) : (
    // In the page's own gutter: the alert stands where a whole screen would, which brings its own.
    <div className="p-4 sm:p-9">
      <NewerVersion />
    </div>
  )
}
