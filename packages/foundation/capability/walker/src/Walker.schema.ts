/**
 * Upward path traversal: the directory chain from a start path toward the root, and first-match scans along it.
 *
 * **Details**
 *
 * Every probe absorbs its own failure, so one unreadable ancestor never hides a valid match above it. `AscendOptions`
 * and the shared `DepthCap` schema bound the ascent; invalid wiring (a relative ceiling, a non-integer cap) dies as a
 * defect rather than failing typed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./internal/identity.ts"
import { quoteJson } from "./internal/quote.ts"

/** Invalid traversal wiring, raised as a defect rather than a recoverable failure. */
class WalkerDefect extends S.TaggedError<WalkerDefect, { readonly brand: unique symbol }>($I.id("WalkerDefect"))(
  "WalkerDefect",
  { message: S.String },
  { description: "Invalid upward traversal wiring." }
) {}

/**
 * A positive finite integer traversal cap, shared by upward and downward traversal.
 *
 * **Details**
 *
 * Accepts integers above the safe-integer range, matching the traversal guards.
 *
 * **Example** (Validate a traversal cap)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { DepthCap } from "@beep/walker/Walker"
 *
 * S.is(DepthCap)(256) // => true
 * S.is(DepthCap)(0) // => false
 * S.is(DepthCap)(2 ** 53) // => true
 * ```
 *
 * @see {@link DepthCap.Encoded} for the depth cap supplied as a number
 * @category models
 */
export const DepthCap = S.Finite.check(
  S.isGreaterThanOrEqualTo(1),
  S.makeFilter(Number.isInteger, {
    description: "A traversal depth must be an integer, including integers above the safe-integer range."
  })
).pipe(
  $I.annotate("DepthCap", {
    description: "A positive finite integer traversal cap, shared by upward and downward traversal."
  })
)

export type DepthCap = typeof DepthCap.Type

export declare namespace DepthCap {
  /**
   * {@link DepthCap} as it is encoded.
   *
   * @see {@link DepthCap} for the schema that checks the depth cap supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * An optional lexical ceiling and cap for upward traversal.
 *
 * **Details**
 *
 * `stopAt` stops after that directory, inclusive. It **must be absolute** and is **normalized before comparison**:
 * the ceiling is matched against each directory's `Path.resolve` form, so a trailing separator, a `.` or `..` segment,
 * or a duplicated separator all stop at the ancestor they name. Normalization governs the comparison only: the chain
 * `ascend` returns is still the lexical one derived from `start`. A ceiling naming no ancestor of `start` never
 * matches and the ascent runs to the filesystem root.
 *
 * `maxDepth` caps the chain's length; it defaults to 256.
 *
 * The `maxDepth` setting uses {@link DepthCap} to bound the chain returned by {@link Walker.ascend}.
 *
 * **Gotchas**
 *
 * A **relative** ceiling is a **defect**, not a typed failure, and is never resolved against the process working
 * directory. A typed error is only loud if somebody handles it, and a config resolver that absorbs every failure into
 * `Option.none()` would turn a typed ceiling rejection into a clean-looking "no config found". `Effect.catch` does not
 * catch defects, so dying is what survives that absorption. Resolving a relative ceiling would be just as bad: the
 * same `stopAt` would name different directories in a hook, a CLI run from a package directory, and a test runner.
 *
 * The ceiling is **lexical, never physical**: a ceiling spelled with symlinks resolved does not match a chain reached
 * through a symlink. Use {@link Walker.ascendWithin} for a physical ceiling.
 *
 * **Example** (Construct an ascent ceiling)
 *
 * ```ts
 * import { AscendOptions } from "@beep/walker/Walker"
 *
 * AscendOptions.make({ stopAt: "/repo", maxDepth: 3 }).stopAt // => "/repo"
 * ```
 *
 * @see {@link AscendOptions.Encoded} for the `stopAt` and `maxDepth` fields
 * @category models
 */
export class AscendOptions extends S.Opaque<AscendOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    stopAt: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Absolute inclusive ceiling, normalized before comparison." })
    ),
    maxDepth: S.optionalKey(DepthCap).pipe(
      S.annotateKey({ description: "Hard cap on chain length; invalid supplied depths remain defects." })
    )
  }).pipe($I.annotate("AscendOptions", { description: "An optional lexical ceiling and cap for upward traversal." }))
) {}

export declare namespace AscendOptions {
  /**
   * The plain, unbranded options shape `Walker.ascend` accepts, so a caller can pass an object literal.
   *
   * @see {@link AscendOptions} for the schema that checks the `stopAt` and `maxDepth` fields
   * @category models
   */
  export interface Encoded {
    readonly stopAt?: string
    readonly maxDepth?: number
  }
}

/** The cap the ascent runs under, 256 when the caller gave none. */
class AscendCap extends S.Opaque<AscendCap, { readonly brand: unique symbol }>()(
  S.Struct({
    maxDepth: S.Finite.pipe(
      S.withDecodingDefaultKey(Effect.succeed(256)),
      S.annotateKey({ description: "The chain-length cap, 256 when none was given." })
    )
  }).pipe($I.annotate("AscendCap", { description: "The chain-length cap an ascent runs under, 256 by default." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

declare namespace AscendCap {
  export interface Encoded {
    readonly maxDepth?: number
  }
}

/** A relative ceiling given to an ascent: the operation, the option that held it, the ceiling and the start. */
interface RelativeCeiling {
  readonly operation: string
  readonly option: string
  readonly ceiling: string
  readonly start: string
}

/** The ceiling-relative die shared by `ascend` and `ascendWithin`: a relative ceiling is invalid wiring. */
const dieRelativeCeiling = (given: RelativeCeiling): Effect.Effect<never> =>
  Effect.die(
    WalkerDefect.make({
      message: `${given.operation}: ${given.option} must be an absolute path, received ${quoteJson(given.ceiling)} (ascending from ${quoteJson(given.start)})`
    })
  )

/** Where a lexical walk stands: the `Path` service, the normalized ceiling, and the directory reached. */
interface Step {
  readonly path: Path.Path
  readonly ceiling: O.Option<string>
  readonly current: string
}

/**
 * True for a relative path made only of parent-directory segments. Its lexical parent is the current directory or a
 * shorter chain of them, which is a descendant of the path, not an ancestor, so a lexical walk must stop there.
 */
const isParentSegmentsOnly = (step: Step): boolean =>
  !step.path.isAbsolute(step.current) &&
  A.every(
    A.filter(Str.split(step.path.sep)(step.path.normalize(step.current)), Str.isNonEmpty),
    (segment) => segment === ".."
  )

/**
 * The parent to visit after the current directory, or none when it is the ceiling, the root, or a relative path made
 * only of `..` segments. Both sides of the ceiling test go through `resolve`, so `/a/b/.` names `/a/b`.
 */
const parentWithin = (step: Step): O.Option<string> => {
  const { path, ceiling, current } = step
  if (O.exists(ceiling, (ceiling) => current === ceiling || path.resolve(current) === ceiling)) return O.none()
  if (isParentSegmentsOnly(step)) return O.none()
  const parent = path.dirname(current)
  return parent === current ? O.none() : O.some(parent)
}

/** What a lexical chain is built from: the `Path` service, the start, the normalized ceiling and the cap. */
interface Chain {
  readonly path: Path.Path
  readonly start: string
  readonly ceiling: O.Option<string>
  readonly maxDepth: number
}

/** The lexical chain from `start`, nearest first, stopped at the ceiling, the root or `maxDepth` entries. */
const lexicalChain = (chain: Chain): ReadonlyArray<string> =>
  A.unfold({ next: O.some(chain.start), depth: 0 }, ({ next, depth }) =>
    depth >= chain.maxDepth
      ? O.none()
      : O.map(
          next,
          (current) =>
            [
              current,
              { next: parentWithin({ path: chain.path, ceiling: chain.ceiling, current }), depth: depth + 1 }
            ] as const
        )
  )

/** One ascent: the start and the options, if any. */
interface Ascent {
  readonly start: string
  readonly options: AscendOptions.Encoded | undefined
}

/** `ascend` with its arguments in place: the start and the options, if any. */
const ascendFrom = Effect.fn("Walker.ascend")(function* (
  ascent: Ascent
): Effect.fn.Return<ReadonlyArray<string>, never, Path.Path> {
  const { start, options } = ascent
  const path = yield* Path.Path
  const { maxDepth } = yield* AscendCap.decodeEffect({ ...options }).pipe(
    Effect.catchTag("SchemaError", (error) =>
      Effect.die(WalkerDefect.make({ message: `Walker.ascend: invalid options, ${error.message}` }))
    )
  )
  if (!S.is(DepthCap)(maxDepth)) {
    return yield* Effect.die(
      WalkerDefect.make({ message: `Walker.ascend: maxDepth must be a positive integer, received ${maxDepth}` })
    )
  }
  const stopAt = O.fromUndefinedOr(options?.stopAt)
  const relativeCeiling = O.filter(stopAt, (stopAt) => !path.isAbsolute(stopAt))
  if (O.isSome(relativeCeiling)) {
    return yield* dieRelativeCeiling({
      operation: "Walker.ascend",
      option: "stopAt",
      ceiling: relativeCeiling.value,
      start
    })
  }
  return lexicalChain({ path, start, ceiling: O.map(stopAt, path.resolve), maxDepth })
})

const ascend: {
  /**
   * Data-first: the start, then the options.
   *
   * **Example** (Ascend from a start to a ceiling)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * Effect.isEffect(Walker.ascend("/repo/app", { stopAt: "/repo" })) // => true
   * ```
   */
  (start: string, options?: AscendOptions.Encoded): Effect.Effect<ReadonlyArray<string>, never, Path.Path>
  /**
   * Data-last: the options first, the start after.
   *
   * **Example** (Ascend in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * const toRepo = Walker.ascend({ stopAt: "/repo" })
   * Effect.isEffect(toRepo("/repo/app")) // => true
   * ```
   */
  (options?: AscendOptions.Encoded): (start: string) => Effect.Effect<ReadonlyArray<string>, never, Path.Path>
} = dual(
  (args) => P.isString(args[0]),
  (start: string, options?: AscendOptions.Encoded): Effect.Effect<ReadonlyArray<string>, never, Path.Path> =>
    ascendFrom({ start, options })
)

/** The options `ascendWithin` takes: the cap only, since the ceiling is its own argument. */
type WithinOptions = Pick<AscendOptions.Encoded, "maxDepth">

/** One ascent within a ceiling: the start, the ceiling, if any, and the options, if any. */
interface AscentWithin {
  readonly start: string
  readonly ceiling: O.Option<string>
  readonly options: WithinOptions | undefined
}

/** `ascendWithin` with its arguments in place: the start, the ceiling and the options, if any. */
const ascendWithinFrom = Effect.fn("Walker.ascendWithin")(function* (
  ascent: AscentWithin
): Effect.fn.Return<ReadonlyArray<string>, never, FileSystem.FileSystem | Path.Path> {
  const { start, ceiling, options } = ascent
  if (O.isNone(ceiling)) return yield* ascend(start, options)
  return yield* ascendToPhysical({ start, ceiling: ceiling.value, options })
})

const ascendWithin: {
  /**
   * Data-first: the start, the ceiling, then the options.
   *
   * **Example** (Ascend to a physical ceiling)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * Effect.isEffect(Walker.ascendWithin("/repo/app", O.some("/repo"), { maxDepth: 8 })) // => true
   * ```
   */
  (
    start: string,
    ceiling: O.Option<string>,
    options?: WithinOptions
  ): Effect.Effect<ReadonlyArray<string>, never, FileSystem.FileSystem | Path.Path>
  /**
   * Data-last: the ceiling and the options first, the start after.
   *
   * **Example** (Ascend to a physical ceiling in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * const toRepo = Walker.ascendWithin(O.some("/repo"), { maxDepth: 8 })
   * Effect.isEffect(toRepo("/repo/app")) // => true
   * ```
   */
  (
    ceiling: O.Option<string>,
    options?: WithinOptions
  ): (start: string) => Effect.Effect<ReadonlyArray<string>, never, FileSystem.FileSystem | Path.Path>
} = dual(
  (args) => P.isString(args[0]),
  (
    start: string,
    ceiling: O.Option<string>,
    options?: WithinOptions
  ): Effect.Effect<ReadonlyArray<string>, never, FileSystem.FileSystem | Path.Path> =>
    ascendWithinFrom({ start, ceiling, options })
)

/** An ascent with a present ceiling: the start, the ceiling and the cap. */
interface Physical {
  readonly start: string
  readonly ceiling: string
  readonly options: WithinOptions | undefined
}

/** `ascendWithin` with a ceiling present: the lexical chain, stopped physically. */
const ascendToPhysical = Effect.fnUntraced(function* (
  physical: Physical
): Effect.fn.Return<ReadonlyArray<string>, never, FileSystem.FileSystem | Path.Path> {
  const { start, ceiling, options } = physical
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  if (!path.isAbsolute(ceiling)) {
    return yield* dieRelativeCeiling({ operation: "Walker.ascendWithin", option: "ceiling", ceiling, start })
  }
  const dirs = yield* ascend(start, { ...options, stopAt: ceiling })
  if (O.exists(A.last(dirs), (last) => path.resolve(last) === path.resolve(ceiling))) return dirs
  const real = yield* Effect.option(fs.realPath(ceiling))
  if (O.isNone(real)) return dirs
  const hit = yield* findRoot(dirs, (dir) => Effect.map(fs.realPath(dir), (resolved) => resolved === real.value))
  return hit.pipe(
    O.flatMap((hit) => A.findFirstIndex(dirs, (dir) => dir === hit)),
    O.match({ onNone: () => dirs, onSome: (index) => A.take(dirs, index + 1) })
  )
})

const firstMatch: {
  /**
   * Data-first: the candidates, then the predicate.
   *
   * **Example** (Find the first accepted candidate)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * Walker.firstMatch(["a", "b"], (candidate) => Effect.succeed(candidate === "b")).pipe(Effect.runSync, O.getOrNull)
   * // => "b"
   * ```
   */
  <E, R>(
    candidates: ReadonlyArray<string>,
    predicate: (candidate: string) => Effect.Effect<boolean, E, R>
  ): Effect.Effect<O.Option<string>, never, R>
  /**
   * Data-last: the predicate first, the candidates after.
   *
   * **Example** (Find the first accepted candidate in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * pipe(["a", "b"], Walker.firstMatch((candidate) => Effect.succeed(candidate === "b")), Effect.runSync, O.getOrNull)
   * // => "b"
   * ```
   */
  <E, R>(
    predicate: (candidate: string) => Effect.Effect<boolean, E, R>
  ): (candidates: ReadonlyArray<string>) => Effect.Effect<O.Option<string>, never, R>
} = dual(
  2,
  Effect.fn("Walker.firstMatch")(function* <E, R>(
    candidates: ReadonlyArray<string>,
    predicate: (candidate: string) => Effect.Effect<boolean, E, R>
  ): Effect.fn.Return<O.Option<string>, never, R> {
    for (const candidate of candidates) {
      const matched = yield* Effect.orElseSucceed(predicate(candidate), () => false)
      if (matched) return O.some(candidate)
    }
    return O.none()
  })
)

const findUpward: {
  /**
   * Data-first: the directories, then the candidates each gives.
   *
   * **Example** (Search for the nearest config file)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * Effect.isEffect(Walker.findUpward(["/repo/app", "/repo"], (dir) => [`${dir}/.apprc`])) // => true
   * ```
   */
  (
    dirs: ReadonlyArray<string>,
    candidatesFor: (dir: string) => ReadonlyArray<string>
  ): Effect.Effect<O.Option<string>, never, FileSystem.FileSystem>
  /**
   * Data-last: the candidates each directory gives first, the directories after.
   *
   * **Example** (Search for the nearest config file in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * const nearestRc = Walker.findUpward((dir) => [`${dir}/.apprc`])
   * Effect.isEffect(nearestRc(["/repo/app", "/repo"])) // => true
   * ```
   */
  (
    candidatesFor: (dir: string) => ReadonlyArray<string>
  ): (dirs: ReadonlyArray<string>) => Effect.Effect<O.Option<string>, never, FileSystem.FileSystem>
} = dual(
  2,
  Effect.fn("Walker.findUpward")(function* (
    dirs: ReadonlyArray<string>,
    candidatesFor: (dir: string) => ReadonlyArray<string>
  ): Effect.fn.Return<O.Option<string>, never, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    const candidates = A.flatMap(dirs, (dir) => candidatesFor(dir))
    return yield* firstMatch(candidates, (candidate) => fs.exists(candidate))
  })
)

const findRoot: {
  /**
   * Data-first: the directories, then the root test.
   *
   * **Example** (Select the nearest root)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * Walker.findRoot(["/repo/app", "/repo"], (dir) => Effect.succeed(dir === "/repo")).pipe(Effect.runSync, O.getOrNull)
   * // => "/repo"
   * ```
   */
  <E, R>(
    dirs: ReadonlyArray<string>,
    isRoot: (dir: string) => Effect.Effect<boolean, E, R>
  ): Effect.Effect<O.Option<string>, never, R>
  /**
   * Data-last: the root test first, the directories after.
   *
   * **Example** (Select the nearest root in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * pipe(["/repo/app", "/repo"], Walker.findRoot((dir) => Effect.succeed(dir === "/repo")), Effect.runSync, O.getOrNull)
   * // => "/repo"
   * ```
   */
  <E, R>(
    isRoot: (dir: string) => Effect.Effect<boolean, E, R>
  ): (dirs: ReadonlyArray<string>) => Effect.Effect<O.Option<string>, never, R>
} = dual(
  2,
  <E, R>(
    dirs: ReadonlyArray<string>,
    isRoot: (dir: string) => Effect.Effect<boolean, E, R>
  ): Effect.Effect<O.Option<string>, never, R> => firstMatch(dirs, isRoot)
)

/**
 * Upward path traversal: the directory chain from a start path to the root, and first-match scans over it.
 *
 * **Example** (Construct an upward traversal)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Walker } from "@beep/walker/Walker"
 *
 * Effect.isEffect(Walker.ascend("/repo/app", { stopAt: "/repo" })) // => true
 * ```
 *
 * @category programs
 */
export abstract class Walker {
  /**
   * Ascend from `start` toward the filesystem root, yielding each directory, nearest first.
   *
   * **Details**
   *
   * Lexical, not physical: `Path.dirname` does not resolve symlinks, so ascending out of a symlinked directory follows
   * the path you were given rather than the real filesystem parent. That is deliberate: config discovery wants the
   * file nearest the path the user named.
   *
   * Bounded twice over: `dirname` is a fixpoint at the root, and `maxDepth` guards a pathological `Path`
   * implementation that never reaches one. `stopAt` is compared in normalized form (see {@link AscendOptions}); a
   * relative ceiling dies, so the error channel stays `never`.
   *
   * **Example** (Ascend to a repository ceiling)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * Effect.isEffect(Walker.ascend("/repo/packages/app", { stopAt: "/repo" })) // => true
   * ```
   *
   * @category programs
   */
  static readonly ascend = ascend

  /**
   * {@link Walker.ascend} bounded by a physical ceiling: stops at the nearest directory whose real path is the
   * ceiling's real path, inclusive.
   *
   * **When to use**
   *
   * When the ceiling came from something that resolves symlinks, such as a repository root from
   * `git rev-parse --show-toplevel`. `ascend` compares `stopAt` lexically, so when `start` is reached through a
   * symlink the chain never spells that root and the walk runs to the filesystem root.
   *
   * **Details**
   *
   * The chain is still the lexical one derived from `start`; only the stopping test is physical. A ceiling the chain
   * already spells stops without touching the filesystem. Otherwise each ancestor's `realPath` is compared with the
   * ceiling's, and a failed probe is absorbed as "not the ceiling". A ceiling that names no ancestor, or cannot itself
   * be resolved, leaves the chain running to the filesystem root, as `ascend` does.
   *
   * The ceiling is an `Option` so "no ceiling" is spelled explicitly: `Option.none()` ascends to the filesystem root
   * exactly as `ascend(start)` does. A present ceiling must be absolute; a relative one dies.
   *
   * **Example** (Construct an ascent with a physical ceiling)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * Effect.isEffect(Walker.ascendWithin("/repo/app", O.some("/repo"))) // => true
   * ```
   *
   * @category programs
   */
  static readonly ascendWithin = ascendWithin

  /**
   * The first candidate whose `predicate` reports true, or `Option.none()`.
   *
   * **Gotchas**
   *
   * Each predicate is absorbed **individually**: a failure on one candidate is treated as "this candidate did not
   * match" and the scan continues, so one unreadable ancestor never hides a valid root above it. Not-found and
   * cannot-look are therefore indistinguishable to the caller.
   *
   * `Effect.catch` catches failures, **not defects**: a predicate that throws surfaces as a defect.
   *
   * **Example** (Continue after a failed candidate)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * const program = Walker.firstMatch(["unreadable", "root"], (candidate) =>
   *   candidate === "unreadable" ? Effect.fail("permission denied") : Effect.succeed(true)
   * )
   * program.pipe(Effect.runSync, O.getOrNull) // => "root"
   * ```
   *
   * @category programs
   */
  static readonly firstMatch = firstMatch

  /**
   * The first existing path among the candidates `candidatesFor` produces for each directory in `dirs`, scanned in
   * order; nearer directories win.
   *
   * **Details**
   *
   * Candidates materialize up front, bounded by the number of directories times the candidates each gives.
   *
   * **Example** (Construct a nearest-file search)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * Effect.isEffect(Walker.findUpward(["/repo/app", "/repo"], (dir) => [`${dir}/.apprc`])) // => true
   * ```
   *
   * @category programs
   */
  static readonly findUpward = findUpward

  /**
   * The first directory in `dirs` that `isRoot` accepts.
   *
   * **Details**
   *
   * `firstMatch` over the directories themselves. `isRoot` is a caller-supplied marker test (a `.git` entry, a
   * workspace file), and its failures are absorbed per directory.
   *
   * **Example** (Select the nearest accepted root)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { Walker } from "@beep/walker/Walker"
   *
   * const program = Walker.findRoot(["/repo/app", "/repo"], (dir) => Effect.succeed(dir === "/repo"))
   * program.pipe(Effect.runSync, O.getOrNull) // => "/repo"
   * ```
   *
   * @category programs
   */
  static readonly findRoot = findRoot
}
