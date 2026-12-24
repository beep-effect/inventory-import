/**
 * The turbo cache a push's steps use, as a schema: the workstation's shared folder, which they read and never write,
 * or, when the hook's environment names none, the clone's own folder, removed with the clone. What a step is told
 * of it, and the lines that say how many tasks a step and the whole push replayed from it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { TurboCounts } from "../Check/CheckRecord.schema.ts"

/**
 * An absolute path to a folder
 *
 * **Details**
 *
 * It starts with `/`. A relative `TURBO_CACHE_DIR` would be read from the clone's root, a folder the clone removes.
 *
 * @see {@link CacheFolder.Encoded} for the cache folder supplied as a string
 * @category models
 */
export const CacheFolder = S.String.check(S.isPattern(/^\//)).pipe(
  $I.annotate("CacheFolder", { description: "An absolute path to a folder" }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type CacheFolder = typeof CacheFolder.Type
export declare namespace CacheFolder {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link CacheFolder} for the schema that checks the cache folder supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The turbo cache a push's steps use
 *
 * **Details**
 *
 * `Shared` is the folder `bun run check` reads and writes on this workstation (`TURBO_CACHE_DIR`), which the steps
 * read and never write. `Own` is the clone's own folder, read and written and removed with the clone, when the hook's
 * environment names no absolute `TURBO_CACHE_DIR`.
 *
 * @see {@link PushCache.Encoded} for the input alternatives `Shared.Encoded` and `Own.Encoded`
 * @see {@link CacheFolder} for the absolute path required for a shared cache
 * @category models
 */
export const PushCache = S.TaggedUnion({
  Shared: {
    folder: CacheFolder.pipe(S.annotateKey({ description: "The workstation's shared turbo cache, read only" }))
  },
  Own: {}
}).pipe($I.annotate("PushCache", { description: "The turbo cache a push's steps use" }))

export type PushCache = typeof PushCache.Type
export declare namespace PushCache {
  /**
   * The `Shared` case.
   *
   * @category models
   */
  export type Shared = Extract<PushCache, { readonly _tag: "Shared" }>
  /**
   * The `Shared` case, encoded.
   *
   * @category models
   */
  export namespace Shared {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Shared"
      readonly folder: string
    }
  }
  /**
   * The `Own` case.
   *
   * @category models
   */
  export type Own = Extract<PushCache, { readonly _tag: "Own" }>
  /**
   * The `Own` case, encoded.
   *
   * @category models
   */
  export namespace Own {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Own"
    }
  }
  /**
   * The value as it is written, encoded.
   *
   * @see {@link PushCache} for the schema that distinguishes the cases `Shared.Encoded` and `Own.Encoded`
   * @category models
   */
  export type Encoded = Shared.Encoded | Own.Encoded
}

/**
 * The cache the hook's environment names: the shared folder when `TURBO_CACHE_DIR` is an absolute path, and the
 * clone's own otherwise.
 *
 * @category constructors
 */
export const pushCacheOf = (variable: O.Option<string>): PushCache =>
  variable.pipe(
    O.map(Str.trim),
    O.filter(CacheFolder.is),
    O.match({
      onNone: () => PushCache.cases.Own.make({}),
      onSome: (folder) => PushCache.cases.Shared.make({ folder })
    })
  )

/**
 * Turbo's counts of several run summaries, summed; none when there are none.
 *
 * @category getters
 */
export const totalCounts = (each: ReadonlyArray<TurboCounts.Encoded>): O.Option<TurboCounts> =>
  A.isReadonlyArrayNonEmpty(each)
    ? O.some(
        TurboCounts.make({
          attempted: A.reduce(each, 0, (sum, counts) => sum + counts.attempted),
          cached: A.reduce(each, 0, (sum, counts) => sum + counts.cached),
          failed: A.reduce(each, 0, (sum, counts) => sum + counts.failed)
        })
      )
    : O.none()

/** Where the replayed tasks came from, in words. */
const cacheWords: (cache: PushCache) => string = PushCache.match({
  Shared: ({ folder }) => `the shared cache ${folder}, which the hook reads and never writes`,
  Own: () => "the clone's own cache, removed with the clone (TURBO_CACHE_DIR names no shared folder)"
})

/**
 * The line a step that ran turbo ends on: how many of its tasks it replayed, of how many, and from which cache.
 *
 * @category formatting
 */
export const stepReplayLine = (input: {
  readonly step: string
  readonly counts: TurboCounts
  readonly cache: PushCache
}): string =>
  `REPLAYED ${input.step}: ${input.counts.cached} of ${input.counts.attempted} tasks from ${cacheWords(input.cache)}.`

/**
 * The receipt's line for the whole push, before its PASS line: the replays of every step summed, and the cache; a push
 * none of whose steps wrote a run summary replayed nothing.
 *
 * @category formatting
 */
export const pushReplayLine = (input: { readonly counts: O.Option<TurboCounts>; readonly cache: PushCache }): string =>
  O.match(input.counts, {
    onNone: () => `REPLAYED nothing: no step wrote a turbo run summary. The cache was ${cacheWords(input.cache)}.`,
    onSome: (counts) =>
      `REPLAYED ${counts.cached} of ${counts.attempted} tasks in this push from ${cacheWords(input.cache)}.`
  })
