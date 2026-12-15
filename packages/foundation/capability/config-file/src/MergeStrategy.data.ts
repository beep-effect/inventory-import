/**
 * How discovered config sources combine into one value: `firstMatch` keeps the highest-priority source,
 * `layeredMerge` deep-merges plain records with higher priority winning.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"

import type { ConfigMatch } from "./ConfigResolver.schema.ts"
import { canMerge, deepMerge } from "./internal/deepMerge.ts"

/**
 * A single configuration source discovered during a resolver-chain pass.
 *
 * @category models
 */
export interface ConfigSource<A> {
  /**
   * How the resolver found it: the anchor directory and the candidate that matched.
   *
   * **Details**
   *
   * Populated by `ConfigFile.discover` for every source it produces: a resolver implementing
   * `ConfigResolver.resolveMatch` reports its own detail, and one that does not yields a bare `{ path }`. Optional on
   * the type so a hand-built `ConfigSource` (a merge-strategy test, a synthetic source) stays valid without one.
   */
  readonly match?: ConfigMatch
  /** The filesystem path the value was read from. */
  readonly path: string
  /** The name of the resolver that found it. */
  readonly resolver: string
  /** The decoded, validated configuration value. */
  readonly value: A
}

/**
 * A source list guaranteed non-empty by the caller.
 *
 * @category models
 */
export type NonEmptySources<A> = readonly [ConfigSource<A>, ...Array<ConfigSource<A>>]

/**
 * Strategy for combining several {@link ConfigSource} entries into one value.
 *
 * **Details**
 *
 * Sources arrive in priority order, highest first. The list is non-empty by construction (the empty case is the
 * pipeline's concern and raises `ConfigFileNotFoundError` before a strategy is ever consulted), so a strategy cannot
 * fail.
 *
 * @category models
 */
export interface MergeStrategy<A> {
  /** The strategy's name, reported on the `Resolved` event. */
  readonly name: string
  /** Combine the sources, highest priority first, into one value. */
  readonly resolve: (sources: NonEmptySources<A>) => Effect.Effect<A>
}

const firstMatch = <A>(): MergeStrategy<A> => ({
  name: "first-match",
  resolve: (sources) => Effect.succeed(sources[0].value)
})

const layeredMerge = <A>(): MergeStrategy<A> => ({
  name: "layered-merge",
  resolve: (sources) => {
    const [lowest, ...higherSources] = A.reverse(sources)
    return Effect.succeed(
      A.reduce(higherSources, lowest.value, (merged, source) => {
        const higher = source.value
        return canMerge(merged, higher) && P.isObject(higher) && P.isObject(merged) ? deepMerge(higher, merged) : higher
      })
    )
  }
})

/**
 * Built-in merge strategies: `firstMatch` (the highest-priority source wins whole) and `layeredMerge` (every source
 * deep-merged, higher priority winning).
 *
 * **Details**
 *
 * Strategies only combine sources; the walk up the directory tree belongs to the `upwardWalk` resolver.
 *
 * Under `layeredMerge`, two values merge only when both are plain records and share a prototype. A document decoded
 * through `Schema.Class` is atomic: the highest-priority instance is returned intact, preserving its identity and
 * private state. `Date`, `Map`, `Set`, `RegExp`, arrays and nested class instances are also taken whole from the
 * highest-priority source that defines them. Compatible nested plain records (a `Schema.Struct` section) merge
 * field-wise. Own enumerable string and symbol keys participate; inherited fields, non-enumerable fields and the
 * string `__proto__` are excluded.
 *
 * **Example** (Create a layered merge strategy)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import type { NonEmptySources } from "@beep/config-file/MergeStrategy"
 * import { MergeStrategy } from "@beep/config-file/MergeStrategy"
 *
 * const sources: NonEmptySources<{ readonly port: number; readonly host?: string }> = [
 *   { path: "local.json", resolver: "local", value: { port: 8080 } },
 *   { path: "base.json", resolver: "base", value: { port: 3000, host: "localhost" } }
 * ]
 * Effect.runSync(MergeStrategy.layeredMerge<{ readonly port: number; readonly host?: string }>().resolve(sources))
 * // => { port: 8080, host: "localhost" }
 * ```
 *
 * @category constructors
 */
export const MergeStrategy = { firstMatch, layeredMerge } as const
