/**
 * A piece of the page's code fetched when it is first needed (a dynamic `import()`), as an Effect that fails with
 * `ChunkNotLoaded` instead of dying. The one thing a reader must not break: a chunk that does not load after a deploy is
 * the page being older than the server (its chunks were replaced), not a bug, and it is said in its own words with a
 * Reload button (`newerVersion` in `SayError.rules.ts`); the page never reloads by itself, so nothing unsaved is lost
 * without the person choosing to reload.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { pageRuntime } from "@beep/browser/PageRuntime"

import { $I } from "./internal/identity.ts"

/**
 * A piece of the page's code that the browser could not load
 *
 * **Details**
 *
 * A piece of the page's code could not be loaded: after a deploy, the page asks for a chunk that is no longer served.
 * `cause` is what the browser rejected with, kept whole with its stack for the log; it stays in the page.
 *
 * @see {@link ChunkNotLoaded.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class ChunkNotLoaded extends S.TaggedError<ChunkNotLoaded, { readonly brand: unique symbol }>(
  $I.id("ChunkNotLoaded")
)(
  "ChunkNotLoaded",
  {
    cause: S.Defect({ includeStack: true }).annotateKey({ description: "What the browser rejected the import with" })
  },
  { description: "A piece of the page's code that the browser could not load" }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => ChunkNotLoaded.make({ cause })

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly encodeOption = S.encodeOption(this)
  static readonly is = S.is(this)
}
export declare namespace ChunkNotLoaded {
  /**
   * `ChunkNotLoaded` as it is encoded.
   *
   * @see {@link ChunkNotLoaded} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ChunkNotLoaded"
    readonly cause: S.Json
  }
}

/**
 * What fetches a chunk: the platform's `() => import("…")`, in the form `Effect.tryPromise` takes.
 *
 * @category models
 */
export type ChunkLoad<A> = Parameters<typeof Effect.tryPromise<A>>[0]

/**
 * Loads a chunk of the page's code: the module, or `ChunkNotLoaded` when the browser could not fetch or run it.
 *
 * **Example** (Identifying a missing chunk so the page can offer Reload)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { loadChunk } from "@inventory/client/Chunk.browser"
 *
 * const stale = loadChunk(() => Promise.reject(new TypeError("Module unavailable")))
 * const failure = await stale.pipe(Effect.flip, Effect.runPromise)
 * failure._tag
 * // => "ChunkNotLoaded"
 * ```
 *
 * @category programs
 */
export const loadChunk = <A>(load: ChunkLoad<A>): Effect.Effect<A, ChunkNotLoaded> =>
  Effect.tryPromise({ try: load, catch: ChunkNotLoaded.fromCause })

/**
 * Fetches a chunk ahead of its use, so it is here when asked for. A chunk that does not load is logged at Debug and
 * dropped: nothing is lost, the place that uses it says so when it asks (`LazyScreen`, `loadChunk`), and no rejection
 * goes unhandled.
 *
 * **When to use**
 *
 * When a person points at a link to Review, start fetching its code. Opening Review can then use the cached module.
 *
 * @category programs
 */
export const prefetchChunk = <A>(load: ChunkLoad<A>): void => {
  pageRuntime().runFork(
    loadChunk(load).pipe(Effect.ignore({ log: "Debug", message: "A chunk fetched ahead did not load" }))
  )
}
