/**
 * An in-memory Effect service that stores versions and resolves ranges against
 * them, with its typed lookup errors.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import type { InvalidRangeError } from "./Range.schema.ts"
import { Range } from "./Range.schema.ts"
import { SemVer } from "./SemVer.ts"
import { VersionDiff } from "./VersionDiff.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Indicates that an extremum (`latest`/`oldest`) was requested from an empty cache.
 *
 * **Example** (Inspect an empty cache failure)
 *
 * ```ts
 * import { EmptyCacheError } from "@beep/semver/VersionCache";
 *
 * EmptyCacheError.make().message // => "Version cache is empty"
 * ```
 * @see {@link EmptyCacheError.Encoded} for the `_tag` field
 * @category errors
 */
export class EmptyCacheError extends S.TaggedError<EmptyCacheError, { readonly brand: unique symbol }>(
  $I.id("EmptyCacheError")
)(
  "EmptyCacheError",
  {},
  {
    description: "Indicates that an extremum (`latest`/`oldest`) was requested from an empty cache."
  }
) {
  /**
   * Returns the diagnostic message for this cache failure.
   *
   * **Example** (Inspect an empty cache failure)
   *
   * ```ts
   * import { EmptyCacheError } from "@beep/semver/VersionCache";
   *
   * EmptyCacheError.make().message // => "Version cache is empty"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return "Version cache is empty"
  }
}
export declare namespace EmptyCacheError {
  /**
   * `EmptyCacheError` as it is encoded.
   *
   * @see {@link EmptyCacheError} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "EmptyCacheError"
  }
}

/**
 * Indicates that a navigation operation (`diff`/`next`/`prev`) referenced a version that is not in the cache.
 *
 * **Example** (Identify the missing version)
 *
 * ```ts
 * import { VersionNotFoundError } from "@beep/semver/VersionCache";
 * import { SemVer } from "@beep/semver/SemVer";
 *
 * const error = VersionNotFoundError.make({ version: SemVer.of(1, 2, 3) });
 * error.message // => "Version not found in cache: 1.2.3"
 * ```
 * @see {@link VersionNotFoundError.Encoded} for the `_tag` and `version` fields
 * @category errors
 */
export class VersionNotFoundError extends S.TaggedError<VersionNotFoundError, { readonly brand: unique symbol }>(
  $I.id("VersionNotFoundError")
)(
  "VersionNotFoundError",
  {
    /** The version that was not found. */
    version: SemVer.pipe(S.annotateKey({ description: "The version that was not found." }))
  },
  {
    description:
      "Indicates that a navigation operation (`diff`/`next`/`prev`) referenced a version that is not in the cache."
  }
) {
  /**
   * Returns the diagnostic message for this cache failure.
   *
   * **Example** (Identify the missing version)
   *
   * ```ts
   * import { VersionNotFoundError } from "@beep/semver/VersionCache";
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * const error = VersionNotFoundError.make({ version: SemVer.of(1, 2, 3) });
   * error.message // => "Version not found in cache: 1.2.3"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Version not found in cache: ${this.version.toString()}`
  }
}
export declare namespace VersionNotFoundError {
  /**
   * `VersionNotFoundError` as it is encoded.
   *
   * @see {@link VersionNotFoundError} for the schema that checks the `_tag` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "VersionNotFoundError"
    readonly version: {
      readonly major: number
      readonly minor: number
      readonly patch: number
      readonly prerelease: ReadonlyArray<string | number>
      readonly build: ReadonlyArray<string>
    }
  }
}

/**
 * Indicates that the cache contains versions but none satisfies the requested range. Carries the range and the versions that were available, and is fully serializable — both payload fields are schema classes.
 *
 * **Example** (Inspect an unmatched range)
 *
 * ```ts
 * import { UnsatisfiedRangeError } from "@beep/semver/VersionCache";
 * import { Range } from "@beep/semver/Range";
 * import * as Effect from "effect/Effect";
 *
 * const range = Effect.runSync(Range.parse("^1.0.0"));
 * const error = UnsatisfiedRangeError.make({ range, available: [] });
 * error.message // => "No version satisfies range >=1.0.0 <2.0.0-0 (0 versions available)"
 * ```
 * @see {@link UnsatisfiedRangeError.Encoded} for fields such as `_tag` and `range`
 * @category errors
 */
export class UnsatisfiedRangeError extends S.TaggedError<UnsatisfiedRangeError, { readonly brand: unique symbol }>(
  $I.id("UnsatisfiedRangeError")
)(
  "UnsatisfiedRangeError",
  {
    /** The range that could not be satisfied. */
    range: Range.pipe(S.annotateKey({ description: "The range that could not be satisfied." })),
    /** The versions that were available for matching. */
    available: S.Array(SemVer).pipe(S.annotateKey({ description: "The versions that were available for matching." }))
  },
  {
    description:
      "Indicates that the cache contains versions but none satisfies the requested range. Carries the range and the versions that were available, and is fully serializable — both payload fields are schema classes."
  }
) {
  /**
   * Returns the diagnostic message for this cache failure.
   *
   * **Example** (Inspect an unmatched range)
   *
   * ```ts
   * import { UnsatisfiedRangeError } from "@beep/semver/VersionCache";
   * import { Range } from "@beep/semver/Range";
   * import * as Effect from "effect/Effect";
   *
   * const range = Effect.runSync(Range.parse("^1.0.0"));
   * const error = UnsatisfiedRangeError.make({ range, available: [] });
   * error.message // => "No version satisfies range >=1.0.0 <2.0.0-0 (0 versions available)"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const count = this.available.length
    return `No version satisfies range ${this.range.toString()} (${count} version${count === 1 ? "" : "s"} available)`
  }
}
export declare namespace UnsatisfiedRangeError {
  /**
   * `UnsatisfiedRangeError` as it is encoded.
   *
   * @see {@link UnsatisfiedRangeError} for the schema that checks fields such as `_tag` and `range`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnsatisfiedRangeError"
    readonly range: {
      readonly sets: ReadonlyArray<
        readonly {
          readonly operator: "=" | ">" | ">=" | "<" | "<="
          readonly version: {
            readonly major: number
            readonly minor: number
            readonly patch: number
            readonly prerelease: ReadonlyArray<string | number>
            readonly build: ReadonlyArray<string>
          }
        }[]
      >
    }
    readonly available: readonly {
      readonly major: number
      readonly minor: number
      readonly patch: number
      readonly prerelease: ReadonlyArray<string | number>
      readonly build: ReadonlyArray<string>
    }[]
  }
}

/**
 * Operations of the {@link VersionCache} service.
 *
 * **Details**
 *
 * Queries read the current state on execution; whole-cache queries (`versions`,
 * `filter`) never fail and return `[]` when nothing matches, while
 * extremum and navigation operations fail typed. `next`/`prev` layer two
 * different absences deliberately: the error channel means "the pivot
 * version is not cached", `Option.none()` means "the pivot is at the
 * boundary".
 *
 * @category services
 */
export interface VersionCacheShape {
  /** Add a single version to the cache. */
  readonly add: (version: SemVer) => Effect.Effect<void>
  /** Diff two cached versions. Fails with {@link VersionNotFoundError} when either is missing. */
  readonly diff: {
    /**
     * Data-first: the version diffed from and the version diffed to, in one call.
     *
     * **Example** (Diff two cached versions)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     * import type { VersionCacheShape } from "@beep/semver/VersionCache";
     * import { VersionCache } from "@beep/semver/VersionCache";
     * import * as Effect from "effect/Effect";
     *
     * const program = Effect.gen(function* () {
     *   const cache: VersionCacheShape = yield* VersionCache;
     *   yield* cache.load([SemVer.of(1, 0, 0), SemVer.of(2, 0, 0)]);
     *   const diff = yield* cache.diff(SemVer.of(1, 0, 0), SemVer.of(2, 0, 0));
     *   return diff.type;
     * });
     *
     * Effect.runSync(program.pipe(Effect.provide(VersionCache.layer))) // => "major"
     * ```
     */
    (self: SemVer, b: SemVer): Effect.Effect<VersionDiff, VersionNotFoundError>
    /**
     * Data-last: the version diffed to first, giving a function of the version diffed from.
     *
     * **Example** (Diff two cached versions, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     * import type { VersionCacheShape } from "@beep/semver/VersionCache";
     * import { VersionCache } from "@beep/semver/VersionCache";
     * import * as Effect from "effect/Effect";
     *
     * const program = Effect.gen(function* () {
     *   const cache: VersionCacheShape = yield* VersionCache;
     *   yield* cache.load([SemVer.of(1, 0, 0), SemVer.of(1, 1, 0)]);
     *   const diff = yield* cache.diff(SemVer.of(1, 1, 0))(SemVer.of(1, 0, 0));
     *   return diff.type;
     * });
     *
     * Effect.runSync(program.pipe(Effect.provide(VersionCache.layer))) // => "minor"
     * ```
     */
    (b: SemVer): (self: SemVer) => Effect.Effect<VersionDiff, VersionNotFoundError>
  }
  /** All cached versions satisfying a range; `[]` when empty or none match. */
  readonly filter: (range: Range) => Effect.Effect<ReadonlyArray<SemVer>>
  /** The highest cached version. Fails with {@link EmptyCacheError} when empty. */
  readonly latest: Effect.Effect<SemVer, EmptyCacheError>
  /** Replace all cached versions with the given array. */
  readonly load: (versions: ReadonlyArray<SemVer>) => Effect.Effect<void>
  /** The next higher cached version, `Option.none()` at the upper boundary. */
  readonly next: (version: SemVer) => Effect.Effect<O.Option<SemVer>, VersionNotFoundError>
  /** The lowest cached version. Fails with {@link EmptyCacheError} when empty. */
  readonly oldest: Effect.Effect<SemVer, EmptyCacheError>
  /** The next lower cached version, `Option.none()` at the lower boundary. */
  readonly prev: (version: SemVer) => Effect.Effect<O.Option<SemVer>, VersionNotFoundError>
  /** Remove a single version from the cache. */
  readonly remove: (version: SemVer) => Effect.Effect<void>
  /** The highest cached version satisfying a range. Fails with {@link UnsatisfiedRangeError} when none match. */
  readonly resolve: (range: Range) => Effect.Effect<SemVer, UnsatisfiedRangeError>
  /**
   * Parse a range expression and resolve it. Fails with
   * {@link InvalidRangeError} when `input` does not parse, or
   * {@link UnsatisfiedRangeError} when it parses but nothing matches.
   */
  readonly resolveString: (input: string) => Effect.Effect<SemVer, InvalidRangeError | UnsatisfiedRangeError>
  /** All cached versions in ascending order; `[]` when empty. */
  readonly versions: Effect.Effect<ReadonlyArray<SemVer>>
}

const search: {
  (arr: ReadonlyArray<SemVer>, target: SemVer): { readonly found: boolean; readonly index: number }
  (target: SemVer): (arr: ReadonlyArray<SemVer>) => { readonly found: boolean; readonly index: number }
} = dual(2, (arr: ReadonlyArray<SemVer>, target: SemVer): { readonly found: boolean; readonly index: number } => {
  let lo = 0
  let hi = arr.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    const cmp = A.getUnsafe(arr, mid).compare(target)
    if (cmp === 0) return { found: true, index: mid }
    if (cmp < 0) lo = mid + 1
    else hi = mid - 1
  }
  return { found: false, index: lo }
})

const dedupeSorted = (versions: ReadonlyArray<SemVer>): ReadonlyArray<SemVer> => {
  const sorted = pipe(versions, SemVer.sort)
  return A.filter(sorted, (v, i) => i === 0 || v.neq(A.getUnsafe(sorted, i - 1)))
}

/**
 * An in-memory sorted version cache: mutation, query, resolution and
 * navigation over a set of {@link SemVer} versions ordered by SemVer
 * precedence. Pure state (a `Ref` of a sorted array) — no IO. Versions that
 * differ only in build metadata occupy one slot.
 *
 * **Details**
 *
 * Provide {@link VersionCache.layer} to construct the live implementation.
 *
 * **Example** (Load cached versions and retrieve the latest)
 *
 * ```ts
 * import { SemVer } from "@beep/semver/SemVer";
 * import { VersionCache } from "@beep/semver/VersionCache";
 * import * as Effect from "effect/Effect";
 *
 * const program = Effect.gen(function* () {
 *   const cache = yield* VersionCache;
 *   yield* cache.load([SemVer.of(1, 0, 0), SemVer.of(2, 0, 0)]);
 *   const latest = yield* cache.latest;
 *   return latest.toString();
 * });
 *
 * Effect.runSync(program.pipe(Effect.provide(VersionCache.layer))) // => "2.0.0"
 * ```
 *
 * @category services
 */
export class VersionCache extends Context.Service<VersionCache, VersionCacheShape>()($I.id("VersionCache")) {
  /**
   * Live implementation backed by a `Ref` of a sorted, deduplicated array.
   * Requires nothing: range strings are parsed with {@link Range.parse}
   * directly.
   *
   * **Example** (Start with an empty live cache)
   *
   * ```ts
   * import { VersionCache } from "@beep/semver/VersionCache";
   * import * as Effect from "effect/Effect";
   *
   * const program = Effect.gen(function* () {
   *   const cache = yield* VersionCache;
   *   return (yield* cache.versions).length;
   * });
   *
   * Effect.runSync(program.pipe(Effect.provide(VersionCache.layer))) // => 0
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<VersionCache> = Layer.effect(
    VersionCache,
    Effect.gen(function* (): Effect.fn.Return<VersionCacheShape> {
      const ref = yield* Ref.make<ReadonlyArray<SemVer>>([])

      const requireNonEmpty = Effect.gen(function* (): Effect.fn.Return<
        A.NonEmptyReadonlyArray<SemVer>,
        EmptyCacheError
      > {
        const arr = yield* Ref.get(ref)
        if (!A.isReadonlyArrayNonEmpty(arr)) {
          return yield* EmptyCacheError.make()
        }
        return arr
      })

      const resolve: VersionCacheShape["resolve"] = Effect.fn("VersionCache.resolve")(function* (
        range: Range
      ): Effect.fn.Return<SemVer, UnsatisfiedRangeError> {
        const arr = yield* Ref.get(ref)
        for (let i = arr.length - 1; i >= 0; i--) {
          const version = A.getUnsafe(arr, i)
          if (range.test(version)) {
            return version
          }
        }
        return yield* UnsatisfiedRangeError.make({ range, available: arr })
      })

      const locate: {
        (arr: ReadonlyArray<SemVer>, version: SemVer): O.Option<number>
        (version: SemVer): (arr: ReadonlyArray<SemVer>) => O.Option<number>
      } = dual(2, (arr: ReadonlyArray<SemVer>, version: SemVer): O.Option<number> => {
        const result = search(arr, version)
        return result.found ? O.some(result.index) : O.none()
      })

      const load: VersionCacheShape["load"] = (versions) => Ref.set(ref, dedupeSorted(versions))

      const add: VersionCacheShape["add"] = (version) =>
        Ref.update(ref, (arr) => {
          const result = search(arr, version)
          if (result.found) return arr
          return [...A.take(arr, result.index), version, ...A.drop(arr, result.index)]
        })

      const remove: VersionCacheShape["remove"] = (version) =>
        Ref.update(ref, (arr) => {
          const result = search(arr, version)
          if (!result.found) return arr
          return [...A.take(arr, result.index), ...A.drop(arr, result.index + 1)]
        })

      const versions: VersionCacheShape["versions"] = Ref.get(ref)

      const latest: VersionCacheShape["latest"] = Effect.map(requireNonEmpty, A.lastNonEmpty).pipe(
        Effect.withSpan("VersionCache.latest")
      )

      const oldest: VersionCacheShape["oldest"] = Effect.map(requireNonEmpty, A.headNonEmpty).pipe(
        Effect.withSpan("VersionCache.oldest")
      )

      const resolveString: VersionCacheShape["resolveString"] = Effect.fn("VersionCache.resolveString")(function* (
        input: string
      ): Effect.fn.Return<SemVer, InvalidRangeError | UnsatisfiedRangeError> {
        const range = yield* Range.parse(input)
        return yield* resolve(range)
      })

      const filter: VersionCacheShape["filter"] = (range) =>
        ref.pipe(
          Ref.get,
          Effect.map((arr) => A.filter(arr, (v) => range.test(v)))
        )

      const diff: VersionCacheShape["diff"] = dual(
        2,
        Effect.fn("VersionCache.diff")(function* (
          self: SemVer,
          b: SemVer
        ): Effect.fn.Return<VersionDiff, VersionNotFoundError> {
          const arr = yield* Ref.get(ref)
          if (O.isNone(locate(arr, self))) {
            return yield* VersionNotFoundError.make({ version: self })
          }
          if (O.isNone(locate(arr, b))) {
            return yield* VersionNotFoundError.make({ version: b })
          }
          return VersionDiff.between(self, b)
        })
      )

      const neighbourOf: {
        (step: number): (version: SemVer) => Effect.Effect<O.Option<SemVer>, VersionNotFoundError>
        (version: SemVer, step: number): Effect.Effect<O.Option<SemVer>, VersionNotFoundError>
      } = dual(
        2,
        Effect.fnUntraced(function* (
          version: SemVer,
          step: number
        ): Effect.fn.Return<O.Option<SemVer>, VersionNotFoundError> {
          const arr = yield* Ref.get(ref)
          const index = locate(arr, version)
          if (O.isNone(index)) {
            return yield* VersionNotFoundError.make({ version })
          }
          return A.get(arr, index.value + step)
        })
      )

      const next: VersionCacheShape["next"] = Effect.fn("VersionCache.next")(function* (
        version: SemVer
      ): Effect.fn.Return<O.Option<SemVer>, VersionNotFoundError> {
        return yield* neighbourOf(version, 1)
      })

      const prev: VersionCacheShape["prev"] = Effect.fn("VersionCache.prev")(function* (
        version: SemVer
      ): Effect.fn.Return<O.Option<SemVer>, VersionNotFoundError> {
        return yield* neighbourOf(version, -1)
      })

      return VersionCache.of({
        load,
        add,
        remove,
        versions,
        latest,
        oldest,
        resolve,
        resolveString,
        filter,
        diff,
        next,
        prev
      })
    })
  )
}
