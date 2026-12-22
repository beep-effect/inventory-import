/**
 * Downward glob-file descent: the files a compiled glob pattern selects below a directory.
 *
 * **Details**
 *
 * `@beep/glob` is a pure matching engine with no filesystem walker, so "files matching a glob under a directory"
 * lives here. The walker is semantics-free: dotfile behaviour, case folding and every other matching option are
 * carried by the compiled pattern the caller hands in. This module never re-derives options; it only reads
 * `literalPath`, `negated` and `enumerationPrefix` and calls `matches` and `mayMatchBelow`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GlobPattern } from "@beep/glob/GlobPattern"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { DepthCap } from "./Walker.schema.ts"
import { $I } from "./internal/identity.ts"
import { quoteJson } from "./internal/quote.ts"
import { parentRealPath, walkFrames } from "./internal/worklist.ts"

/**
 * What an unreadable directory mid-walk does: fail the walk, skip it, or record it beside the matches.
 *
 * **Example** (Name the record mode)
 *
 * ```ts
 * import { OnUnreadable } from "@beep/walker/Descend"
 *
 * OnUnreadable.is.Record("Record") // => true
 * ```
 *
 * @see {@link OnUnreadable.Encoded} for the input alternatives including `"Fail"` and `"Skip"`
 * @category models
 */
export const OnUnreadable = LiteralKit(["Fail", "Skip", "Record"]).pipe(
  $I.annotate("OnUnreadable", {
    description: "What an unreadable directory mid-walk does: fail the walk, skip it, or record it beside the matches."
  })
)

export type OnUnreadable = typeof OnUnreadable.Type

export declare namespace OnUnreadable {
  /**
   * {@link OnUnreadable} as it is encoded.
   *
   * @see {@link OnUnreadable} for the schema that distinguishes the cases including `"Fail"` and `"Skip"`
   * @category models
   */
  export type Encoded = "Fail" | "Skip" | "Record"
}

/**
 * The unreadable-directory modes whose descent returns a plain array of matches.
 *
 * **Example** (Validate an array-returning mode)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { OnUnreadableArray } from "@beep/walker/Descend"
 *
 * S.is(OnUnreadableArray)("Skip") // => true
 * S.is(OnUnreadableArray)("Record") // => false
 * ```
 *
 * @see {@link OnUnreadableArray.Encoded} for the input alternatives `"Fail"` and `"Skip"`
 * @see {@link OnUnreadable} for the complete policy list, including the recording option
 * @category models
 */
export const OnUnreadableArray = OnUnreadable.pick(["Fail", "Skip"]).pipe(
  $I.annotate("OnUnreadableArray", {
    description: "The unreadable-directory modes whose descent returns a plain array of matches."
  })
)

export type OnUnreadableArray = typeof OnUnreadableArray.Type

export declare namespace OnUnreadableArray {
  /**
   * {@link OnUnreadableArray} as it is encoded.
   *
   * @see {@link OnUnreadableArray} for the schema that distinguishes the cases `"Fail"` and `"Skip"`
   * @category models
   */
  export type Encoded = "Fail" | "Skip"
}

/** The one unreadable-directory mode whose descent returns a {@link DescendResult}. */
const OnUnreadableRecord = OnUnreadable.pick(["Record"]).pipe(
  $I.annotate("OnUnreadableRecord", { description: "The unreadable-directory mode that records each directory." })
)

/**
 * Whether a stat failure other than `NotFound` is skipped or fails the walk.
 *
 * **Example** (Name the strict mode)
 *
 * ```ts
 * import { OnStatError } from "@beep/walker/Descend"
 *
 * OnStatError.is.Fail("Fail") // => true
 * ```
 *
 * @see {@link OnStatError.Encoded} for the input alternatives `"Skip"` and `"Fail"`
 * @category models
 */
export const OnStatError = LiteralKit(["Skip", "Fail"]).pipe(
  $I.annotate("OnStatError", {
    description: "Whether a stat failure other than `NotFound` is skipped or fails the walk."
  })
)

export type OnStatError = typeof OnStatError.Type

export declare namespace OnStatError {
  /**
   * {@link OnStatError} as it is encoded.
   *
   * @see {@link OnStatError} for the schema that distinguishes the cases `"Skip"` and `"Fail"`
   * @category models
   */
  export type Encoded = "Skip" | "Fail"
}

/**
 * Why a downward walk failed: a directory it could not read, a walk past its depth cap, or a strict stat failure.
 *
 * **Example** (Name a depth failure)
 *
 * ```ts
 * import { DescendErrorReason } from "@beep/walker/Descend"
 *
 * DescendErrorReason.is.DepthExceeded("DepthExceeded") // => true
 * ```
 *
 * @see {@link DescendErrorReason.Encoded} for the input alternatives including `"UnreadableDirectory"` and `"DepthExceeded"`
 * @category models
 */
export const DescendErrorReason = LiteralKit(["UnreadableDirectory", "DepthExceeded", "StatFailed"]).pipe(
  $I.annotate("DescendErrorReason", {
    description:
      "Why a downward walk failed: a directory it could not read, a walk past its depth cap, or a strict stat failure."
  })
)

export type DescendErrorReason = typeof DescendErrorReason.Type

export declare namespace DescendErrorReason {
  /**
   * {@link DescendErrorReason} as it is encoded.
   *
   * @see {@link DescendErrorReason} for the schema that distinguishes the cases including `"UnreadableDirectory"` and `"DepthExceeded"`
   * @category models
   */
  export type Encoded = "UnreadableDirectory" | "DepthExceeded" | "StatFailed"
}

/** Invalid downward traversal wiring, raised as a defect. */
class DescendDefect extends S.TaggedError<DescendDefect, { readonly brand: unique symbol }>($I.id("DescendDefect"))(
  "DescendDefect",
  { message: S.String },
  { description: "Invalid downward traversal wiring." }
) {}

const descendOptionFields = {
  cwd: S.String.pipe(S.annotateKey({ description: "Absolute directory the pattern is resolved against." })),
  followSymlinks: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Whether symlinked directories are followed with per-branch cycle safety." })
  ),
  onStatError: S.optionalKey(OnStatError).pipe(
    S.annotateKey({ description: "Whether non-NotFound stat failures are skipped (default) or fail typed." })
  ),
  maxDepth: S.optionalKey(DepthCap).pipe(
    S.annotateKey({ description: "Hard cap on directory depth below the literal prefix." })
  ),
  prune: S.String.pipe(S.Array, S.optionalKey, S.annotateKey({ description: "Directory names never descended into." }))
}

/**
 * Downward traversal options for a descent that returns a plain match array.
 *
 * **Details**
 *
 * `onUnreadable` admits `"Fail"` (the default) and `"Skip"` only: an unreadable directory either fails the walk
 * typed, since a silently swallowed subtree is missing membership dressed as an empty one, or is skipped. To collect
 * the offending directories pass {@link DescendRecordOptions}; `"Record"` is not a member here because this type
 * selects the overload that returns a bare array.
 *
 * `cwd` is required: the walk never reads `process.cwd()`. `maxDepth` defaults to 256 levels below the pattern's
 * literal prefix. `prune` defaults to `["node_modules", ".git"]`, a custom list replaces that default, and it
 * suppresses directories only, so a file named `.git` (a gitlink) stays matchable. `onStatError` is independent of
 * `onUnreadable`: under `"Fail"` every listed entry is stat'ed before matching or pruning, yet pruned and unreachable
 * directories are still never entered.
 *
 * **Example** (Construct array-returning descent options)
 *
 * ```ts
 * import { DescendOptions } from "@beep/walker/Descend"
 *
 * DescendOptions.make({ cwd: "/repo", onUnreadable: "Skip" }).onUnreadable // => "Skip"
 * ```
 *
 * @see {@link DescendOptions.Encoded} for fields such as `cwd` and `followSymlinks`
 * @category models
 */
export class DescendOptions extends S.Opaque<DescendOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...descendOptionFields,
    onUnreadable: S.optionalKey(OnUnreadableArray).pipe(
      S.annotateKey({ description: "Whether unreadable directories fail or are skipped; record mode is excluded." })
    )
  }).pipe(
    $I.annotate("DescendOptions", {
      description: "Downward traversal options for a descent that returns a plain match array."
    })
  )
) {}

export declare namespace DescendOptions {
  /**
   * The plain, unbranded options shape `descend` accepts for array-returning descent.
   *
   * @see {@link DescendOptions} for the schema that checks fields such as `cwd` and `followSymlinks`
   * @category models
   */
  export interface Encoded {
    readonly cwd: string
    readonly followSymlinks?: boolean
    readonly onStatError?: OnStatError.Encoded
    readonly maxDepth?: number
    readonly prune?: ReadonlyArray<string>
    readonly onUnreadable?: OnUnreadableArray.Encoded
  }
}

/**
 * Downward traversal options for record-mode descent, which returns a DescendResult.
 *
 * **Details**
 *
 * A separate type rather than `DescendOptions` admitting `"Record"`, because the two options types choose between
 * two different return types. A value widened to `DescendOptions` that held `"Record"` would select the
 * array-returning overload while the implementation resolved a {@link DescendResult}, and every array method on it
 * would fail with no type error anywhere.
 *
 * Unlike {@link DescendOptions}, this mode returns a {@link DescendResult} that includes unreadable directories.
 *
 * **Example** (Construct record-mode descent options)
 *
 * ```ts
 * import { DescendRecordOptions } from "@beep/walker/Descend"
 *
 * DescendRecordOptions.make({ cwd: "/repo", onUnreadable: "Record" }).onUnreadable // => "Record"
 * ```
 *
 * @see {@link DescendRecordOptions.Encoded} for fields such as `cwd` and `followSymlinks`
 * @category models
 */
export class DescendRecordOptions extends S.Opaque<DescendRecordOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...descendOptionFields,
    onUnreadable: OnUnreadableRecord.pipe(
      S.annotateKey({ description: "Collect every unreadable directory rather than failing or discarding it." })
    )
  }).pipe(
    $I.annotate("DescendRecordOptions", {
      description: "Downward traversal options for record-mode descent, which returns a DescendResult."
    })
  )
) {}

export declare namespace DescendRecordOptions {
  /**
   * The plain, unbranded options shape `descend` accepts for record-mode descent.
   *
   * @see {@link DescendRecordOptions} for the schema that checks fields such as `cwd` and `followSymlinks`
   * @category models
   */
  export interface Encoded {
    readonly cwd: string
    readonly followSymlinks?: boolean
    readonly onStatError?: OnStatError.Encoded
    readonly maxDepth?: number
    readonly prune?: ReadonlyArray<string>
    readonly onUnreadable: "Record"
  }
}

/**
 * An unreadable directory and its original filesystem failure.
 *
 * **Details**
 *
 * `path` is the directory's path relative to `cwd`, POSIX separators. `cause` is the very failure the walk absorbed
 * (`readDirectory`'s, or for a symlinked directory under `followSymlinks`, `realPath`'s), never `NotFound`: a
 * vanished directory is a benign race and is not recorded.
 *
 * **Gotchas**
 *
 * The walk base appears as the empty string `""`, since its own `cwd`-relative path is empty, so an unreadable base
 * yields `{ matches: [], unreadable: [{ path: "", cause }] }`.
 *
 * **Example** (Validate an unreadable directory record)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { UnreadableDirectory } from "@beep/walker/Descend"
 *
 * S.is(UnreadableDirectory)({ path: "src", cause: "permission denied" }) // => false
 * ```
 *
 * @see {@link UnreadableDirectory.Encoded} for the `path` and `cause` fields
 * @see {@link DescendResult} for the result that collects unreadable directories
 * @category models
 */
export class UnreadableDirectory extends S.Opaque<UnreadableDirectory, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(
      S.annotateKey({ description: "The cwd-relative POSIX directory path; the base is an empty string." })
    ),
    cause: S.instanceOf(PlatformError.PlatformError).pipe(
      S.annotateKey({ description: "The absorbed readDirectory or realPath failure." })
    )
  }).pipe(
    $I.annotate("UnreadableDirectory", { description: "An unreadable directory and its original filesystem failure." })
  )
) {}

export declare namespace UnreadableDirectory {
  /**
   * The plain, unbranded shape of a {@link UnreadableDirectory}.
   *
   * @see {@link UnreadableDirectory} for the schema that checks the `path` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly cause: PlatformError.PlatformError
  }
}

/**
 * Matches and unreadable directories collected in record mode.
 *
 * **Details**
 *
 * `matches` are the matching file paths relative to `cwd`, POSIX separators, sorted: the same shape as the array the
 * other modes return. `unreadable` holds each directory that could not be read for a reason other than `NotFound`,
 * with its cause, in walk order.
 *
 * **Example** (Inspect an empty recorded result)
 *
 * ```ts
 * import { DescendResult } from "@beep/walker/Descend"
 *
 * DescendResult.make({ matches: [], unreadable: [] }).matches.length // => 0
 * ```
 *
 * @see {@link DescendResult.Encoded} for the `matches` and `unreadable` fields
 * @see {@link DescendRecordOptions} for the options that select record mode
 * @see {@link UnreadableDirectory} for the path and cause recorded for each unreadable directory
 * @category models
 */
export class DescendResult extends S.Opaque<DescendResult, { readonly brand: unique symbol }>()(
  S.Struct({
    matches: S.Array(S.String).pipe(
      S.annotateKey({ description: "Matching cwd-relative POSIX file paths, in lexical order." })
    ),
    unreadable: S.Array(UnreadableDirectory).pipe(
      S.annotateKey({ description: "Unreadable directories and their causes, in walk order." })
    )
  }).pipe($I.annotate("DescendResult", { description: "Matches and unreadable directories collected in record mode." }))
) {}

export declare namespace DescendResult {
  /**
   * The plain, unbranded shape of a {@link DescendResult}.
   *
   * @see {@link DescendResult} for the schema that checks the `matches` and `unreadable` fields
   * @category models
   */
  export interface Encoded {
    readonly matches: ReadonlyArray<string>
    readonly unreadable: ReadonlyArray<UnreadableDirectory.Encoded>
  }
}

/**
 * Typed failure raised by `descend`: a directory mid-walk was unreadable, a strict stat failed, or the walk
 * descended past `maxDepth`.
 *
 * **Details**
 *
 * Depth exhaustion is a typed failure, never a truncation: silent truncation silently changes what matches. `path`
 * is the offending path relative to `cwd` (`""` is the walk's base); `cause` is the original stat failure for
 * `"StatFailed"`, and `limit` the depth cap for `"DepthExceeded"`.
 *
 * **Example** (Report an unreadable directory)
 *
 * ```ts
 * import { DescendError } from "@beep/walker/Descend"
 *
 * DescendError.make({ pattern: "src/*.ts", reason: "UnreadableDirectory", path: "src" }).message
 * // => "glob descent for \"src/*.ts\" could not read \"src\""
 * ```
 *
 * @see {@link DescendError.Encoded} for fields such as `_tag` and `pattern`
 * @see {@link DescendErrorReason} for the possible reasons for stopping the walk
 * @category errors
 */
export class DescendError extends S.TaggedError<DescendError, { readonly brand: unique symbol }>($I.id("DescendError"))(
  "DescendError",
  {
    pattern: S.String.pipe(S.annotateKey({ description: "The glob pattern's source text." })),
    reason: DescendErrorReason.pipe(
      S.annotateKey({ description: "Why the walk failed: directory read, strict stat, or depth exhaustion." })
    ),
    path: S.String.pipe(
      S.annotateKey({ description: 'The offending path, relative to `cwd` (`""` is the walk\'s base).' })
    ),
    cause: S.optionalKey(S.instanceOf(PlatformError.PlatformError)).pipe(
      S.annotateKey({ description: "The original filesystem failure for strict stat errors." })
    ),
    limit: S.optionalKey(S.Finite).pipe(
      S.annotateKey({ description: 'The depth cap, present when `reason` is `"DepthExceeded"`.' })
    )
  },
  {
    description:
      "Typed failure raised by `descend`: a directory mid-walk was unreadable, a strict stat failed, or the walk descended past `maxDepth`."
  }
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )

  /**
   * The pattern and the offending directory, in words.
   *
   * **Details**
   *
   * An empty directory path is shown as the base directory; a depth failure names the cap when there is one.
   *
   * **Example** (Read a descent failure message)
   *
   * ```ts
   * import { DescendError } from "@beep/walker/Descend"
   *
   * DescendError.make({ pattern: "src/*.ts", reason: "StatFailed", path: "" }).message
   * // => "glob descent for \"src/*.ts\" could not stat the base directory"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    const where = Str.isEmpty(this.path) ? "the base directory" : quoteJson(this.path)
    const pattern = quoteJson(this.pattern)
    const cap = O.match(O.fromUndefinedOr(this.limit), { onNone: () => "the depth cap", onSome: (limit) => `${limit}` })
    return DescendErrorReason.match(this.reason, {
      UnreadableDirectory: () => `glob descent for ${pattern} could not read ${where}`,
      StatFailed: () => `glob descent for ${pattern} could not stat ${where}`,
      DepthExceeded: () => `glob descent for ${pattern} descended past ${cap} levels below ${where}`
    })
  }
}

export declare namespace DescendError {
  /**
   * The plain shape of a {@link DescendError}.
   *
   * @see {@link DescendError} for the schema that checks fields such as `_tag` and `pattern`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DescendError"
    readonly pattern: string
    readonly reason: DescendErrorReason.Encoded
    readonly path: string
    readonly cause?: PlatformError.PlatformError
    readonly limit?: number
  }
}

/** The settings a walk runs under once every option left out has its default. */
class DescendDefaults extends S.Opaque<DescendDefaults, { readonly brand: unique symbol }>()(
  S.Struct({
    cwd: S.String.pipe(S.annotateKey({ description: "Absolute directory the pattern is resolved against." })),
    maxDepth: S.Finite.pipe(
      S.withDecodingDefaultKey(Effect.succeed(256)),
      S.annotateKey({ description: "The depth cap, 256 when none was given." })
    ),
    prune: S.Array(S.String).pipe(
      S.withDecodingDefaultKey(Effect.succeed<ReadonlyArray<string>>(["node_modules", ".git"])),
      S.annotateKey({
        description: "Directory names never descended into, node_modules and .git when none were given."
      })
    ),
    onUnreadable: OnUnreadable.pipe(
      S.withDecodingDefaultKey(Effect.succeed<OnUnreadable>("Fail")),
      S.annotateKey({ description: "What an unreadable directory does, Fail when not given." })
    ),
    onStatError: OnStatError.pipe(
      S.withDecodingDefaultKey(Effect.succeed<OnStatError>("Skip")),
      S.annotateKey({ description: "What a stat failure does, Skip when not given." })
    ),
    followSymlinks: S.Boolean.pipe(
      S.withDecodingDefaultKey(Effect.succeed(false)),
      S.annotateKey({ description: "Whether symlinked directories are followed, false when not given." })
    )
  }).pipe($I.annotate("DescendDefaults", { description: "The settings a descent runs under, defaults applied." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

declare namespace DescendDefaults {
  export interface Encoded {
    readonly cwd: string
    readonly maxDepth?: number
    readonly prune?: ReadonlyArray<string>
    readonly onUnreadable?: OnUnreadable.Encoded
    readonly onStatError?: OnStatError.Encoded
    readonly followSymlinks?: boolean
  }
}

/** The options `descend` takes in either mode. */
type DescendAnyOptions = DescendOptions.Encoded | DescendRecordOptions.Encoded

/** One walk's settings: its pattern, its options with their defaults, and the unreadable directories it recorded. */
interface DescendSettings {
  readonly pattern: GlobPattern
  readonly cwd: string
  readonly maxDepth: number
  readonly prune: HashSet.HashSet<string>
  readonly onUnreadable: OnUnreadable
  readonly onStatError: OnStatError
  readonly followSymlinks: boolean
  readonly unreadable: MutableRef.MutableRef<ReadonlyArray<UnreadableDirectory>>
}

/** A queued directory: its `cwd`-relative and absolute paths, its depth, and the real paths of its branch. */
interface DescendFrame {
  readonly relative: string
  readonly absolute: string
  readonly depth: number
  readonly ancestors: ReadonlyArray<string>
}

/** One path the walk looks at: the settings, its absolute path and its `cwd`-relative path. */
interface Probe {
  readonly settings: DescendSettings
  readonly absolute: string
  readonly relative: string
}

/** One entry of a listed directory: the settings, the frame it was listed in, and its name. */
interface Listed {
  readonly settings: DescendSettings
  readonly frame: DescendFrame
  readonly entry: string
}

/** A listed entry the walk may enter: a {@link Listed} with its relative and absolute paths. */
interface Child extends Listed {
  readonly relative: string
  readonly absolute: string
}

const ENTRY_CONCURRENCY = 16

const NO_ANCESTORS: ReadonlyArray<string> = []

/** True when a relative path climbs above `cwd` through `..` segments. */
const escapesCwd = (relative: string): boolean =>
  pipe(
    Str.split(relative, "/"),
    A.filter((segment) => Str.isNonEmpty(segment) && segment !== "."),
    A.scan(0, (depth, segment) => depth + (segment === ".." ? -1 : 1)),
    A.some((depth) => depth < 0)
  )

/** What a walk is asked: the pattern and the options it was given. */
interface Request {
  readonly pattern: GlobPattern
  readonly options: DescendAnyOptions
}

/** The settings one walk runs under. */
const settingsOf = Effect.fnUntraced(function* ({ pattern, options }: Request): Effect.fn.Return<DescendSettings> {
  const decoded = yield* DescendDefaults.decodeEffect(options).pipe(
    Effect.catchTag("SchemaError", (error) =>
      Effect.die(DescendDefect.make({ message: `Walker.descend: invalid options, ${error.message}` }))
    )
  )
  return {
    pattern,
    cwd: decoded.cwd,
    maxDepth: decoded.maxDepth,
    prune: HashSet.fromIterable(decoded.prune),
    onUnreadable: decoded.onUnreadable,
    onStatError: decoded.onStatError,
    followSymlinks: decoded.followSymlinks,
    unreadable: MutableRef.make<ReadonlyArray<UnreadableDirectory>>([])
  }
})

const isFileKind = (kind: FileSystem.File.Info["type"]): boolean => kind === "File"
const isDirectoryKind = (kind: FileSystem.File.Info["type"]): boolean => kind === "Directory"

/** What a path is, followed through links: none when it is not there, or when its stat failed and failures skip. */
const typeOf = Effect.fnUntraced(function* (
  probe: Probe
): Effect.fn.Return<O.Option<FileSystem.File.Type>, DescendError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs.stat(probe.absolute).pipe(
    Effect.map((info) => O.some(info.type)),
    Effect.catchReason(
      "PlatformError",
      "NotFound",
      () => Effect.succeedNone,
      (_reason, cause) =>
        OnStatError.is.Skip(probe.settings.onStatError)
          ? Effect.succeedNone
          : Effect.fail(
              DescendError.make({
                pattern: probe.settings.pattern.source,
                reason: "StatFailed",
                path: probe.relative,
                cause
              })
            )
    )
  )
})

/** True when the path is a symbolic link. */
const isSymbolicLink = Effect.fnUntraced(function* (
  absolute: string
): Effect.fn.Return<boolean, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs.readLink(absolute).pipe(
    Effect.as(true),
    Effect.orElseSucceed(() => false)
  )
})

/** Where an unreadable directory is absorbed: the settings and its relative path. */
interface Absorb {
  readonly settings: DescendSettings
  readonly relative: string
}

/** An unreadable directory settled by the walk's mode: `Fail` fails typed, `Skip` reads as nothing, `Record` keeps it. */
const settleUnreadable =
  (absorb: Absorb) =>
  (cause: PlatformError.PlatformError): Effect.Effect<O.Option<never>, DescendError> =>
    OnUnreadable.match(absorb.settings.onUnreadable, {
      Fail: () =>
        Effect.fail(
          DescendError.make({
            pattern: absorb.settings.pattern.source,
            reason: "UnreadableDirectory",
            path: absorb.relative
          })
        ),
      Skip: () => Effect.succeedNone,
      Record: () =>
        Effect.sync(() => {
          MutableRef.update(
            absorb.settings.unreadable,
            A.append(UnreadableDirectory.make({ path: absorb.relative, cause }))
          )
          return O.none()
        })
    })

/** A directory read that failed, settled by the walk's mode: `NotFound` reads as nothing, the rest as the mode says. */
const absorbUnreadable =
  (absorb: Absorb) =>
  <A, R>(self: Effect.Effect<A, PlatformError.PlatformError, R>): Effect.Effect<O.Option<A>, DescendError, R> =>
    self.pipe(
      Effect.asSome,
      Effect.catchReason(
        "PlatformError",
        "NotFound",
        () => Effect.succeedNone,
        (_reason, cause) => settleUnreadable(absorb)(cause)
      )
    )

/** A directory's real path, or none when it vanished or its unreadable failure was absorbed. */
const realPathOf = Effect.fnUntraced(function* (
  probe: Probe
): Effect.fn.Return<O.Option<string>, DescendError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs
    .realPath(probe.absolute)
    .pipe(absorbUnreadable({ settings: probe.settings, relative: probe.relative }))
})

/** The names a frame's directory lists, or none when it vanished or its unreadable failure was absorbed. */
const readEntries = Effect.fnUntraced(function* (
  listing: Pick<Listed, "settings" | "frame">
): Effect.fn.Return<O.Option<ReadonlyArray<string>>, DescendError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs
    .readDirectory(listing.frame.absolute)
    .pipe(absorbUnreadable({ settings: listing.settings, relative: listing.frame.relative }))
})

/** The walk's answer in its mode: the bare matches, or the matches with the unreadable directories recorded. */
const finish =
  (settings: DescendSettings) =>
  (matches: ReadonlyArray<string>): ReadonlyArray<string> | DescendResult =>
    OnUnreadable.is.Record(settings.onUnreadable)
      ? DescendResult.make({ matches, unreadable: MutableRef.get(settings.unreadable) })
      : matches

/** A literal pattern's one match: the path itself when it is a file. */
const literalMatches = Effect.fnUntraced(function* (
  given: Pick<Probe, "settings" | "relative">
): Effect.fn.Return<ReadonlyArray<string>, DescendError, FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path
  if (escapesCwd(given.relative)) return A.empty<string>()
  const kind = yield* typeOf({ ...given, absolute: path.join(given.settings.cwd, given.relative) })
  return O.exists(kind, isFileKind) ? A.of(given.relative) : A.empty<string>()
})

/** The frame the walk starts from: the pattern's literal prefix, or `cwd` for a negated pattern. */
const resolveBase = Effect.fnUntraced(function* (
  settings: DescendSettings
): Effect.fn.Return<O.Option<DescendFrame>, DescendError, FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path
  const base = settings.pattern.negated ? "" : Str.replace(/\/+$/, "")(settings.pattern.enumerationPrefix)
  if (escapesCwd(base)) return O.none<DescendFrame>()
  const absolute = Str.isEmpty(base) ? settings.cwd : path.join(settings.cwd, base)
  const kind = yield* typeOf({ settings, absolute, relative: base })
  if (!O.exists(kind, isDirectoryKind)) return O.none<DescendFrame>()
  if (!settings.followSymlinks) {
    return O.some<DescendFrame>({ relative: base, absolute, depth: 0, ancestors: NO_ANCESTORS })
  }
  const real = yield* realPathOf({ settings, absolute, relative: base })
  return O.map(real, (real): DescendFrame => ({ relative: base, absolute, depth: 0, ancestors: A.of(real) }))
})

/**
 * The real paths of a child's branch, or none when the child must not be entered: a link while links are not
 * followed, a link that cannot be resolved, or a directory already on its own branch (a cycle).
 */
const childAncestors = Effect.fnUntraced(function* (
  child: Child
): Effect.fn.Return<O.Option<ReadonlyArray<string>>, DescendError, FileSystem.FileSystem | Path.Path> {
  const { settings, frame, entry, relative, absolute } = child
  const path = yield* Path.Path
  const linked = yield* isSymbolicLink(absolute)
  if (!settings.followSymlinks) return linked ? O.none<ReadonlyArray<string>>() : O.some(frame.ancestors)
  const real = linked
    ? yield* realPathOf({ settings, absolute, relative })
    : O.some(path.join(parentRealPath(frame.ancestors, frame.absolute), entry))
  return pipe(
    real,
    O.filter((real) => !A.contains(frame.ancestors, real)),
    O.map((real) => A.append(frame.ancestors, real))
  )
})

/** A child directory queued as a frame, or a typed failure when it lies past the depth cap. */
const enqueueChild = Effect.fnUntraced(function* (
  child: Child
): Effect.fn.Return<O.Option<DescendFrame>, DescendError, FileSystem.FileSystem | Path.Path> {
  const { settings, frame, relative, absolute } = child
  const ancestors = yield* childAncestors(child)
  if (O.isNone(ancestors)) return O.none<DescendFrame>()
  if (frame.depth + 1 > settings.maxDepth) {
    return yield* DescendError.make({
      pattern: settings.pattern.source,
      reason: "DepthExceeded",
      path: frame.relative,
      limit: settings.maxDepth
    })
  }
  return O.some<DescendFrame>({ relative, absolute, depth: frame.depth + 1, ancestors: ancestors.value })
})

/** True when the walk may enter a listed entry: it is not pruned and the pattern could still match below it. */
const isDescendable = (child: Pick<Child, "settings" | "entry" | "relative">): boolean =>
  !HashSet.has(child.settings.prune, child.entry) && child.settings.pattern.mayMatchBelow(child.relative)

/** The `cwd`-relative path of an entry listed in a frame. */
const entryPath = (listed: Pick<Listed, "frame" | "entry">): string =>
  Str.isEmpty(listed.frame.relative) ? listed.entry : `${listed.frame.relative}/${listed.entry}`

/** True when an entry costs no `stat`: it can neither match nor be entered, and stat failures are skipped anyway. */
const needsNoStat = (given: {
  readonly settings: DescendSettings
  readonly file: boolean
  readonly directory: boolean
}): boolean => !given.file && !given.directory && OnStatError.is.Skip(given.settings.onStatError)

/** What one listed entry is to the walk: a matching file, a frame to read, or nothing. */
const classifyEntry = Effect.fnUntraced(function* (
  listed: Listed
): Effect.fn.Return<O.Option<string | DescendFrame>, DescendError, FileSystem.FileSystem | Path.Path> {
  const { settings, frame, entry } = listed
  const relative = entryPath(listed)
  const file = settings.pattern.matches(relative)
  const directory = isDescendable({ settings, entry, relative })
  if (needsNoStat({ settings, file, directory })) return O.none<string | DescendFrame>()
  const path = yield* Path.Path
  const absolute = path.join(frame.absolute, entry)
  const kind = yield* typeOf({ settings, absolute, relative })
  if (file && O.exists(kind, isFileKind)) return O.some<string | DescendFrame>(relative)
  if (directory && O.exists(kind, isDirectoryKind))
    return yield* enqueueChild({ settings, frame, entry, relative, absolute })
  return O.none<string | DescendFrame>()
})

/** What one listing yields: the files it matched and the frames still to visit. */
interface Collected {
  readonly results: ReadonlyArray<string>
  readonly frames: ReadonlyArray<DescendFrame>
}

/** The outcomes of one listing split by where they belong: files to the results, frames to the worklist. */
const collectOutcomes = (outcomes: ReadonlyArray<O.Option<string | DescendFrame>>): Collected => {
  const [results, frames] = A.partition(A.getSomes(outcomes), (outcome): Result.Result<string, DescendFrame> =>
    P.isString(outcome) ? Result.succeed(outcome) : Result.fail(outcome)
  )
  return { results, frames }
}

/**
 * The files the worklist finds below a root: each frame is listed, its entries classified, matches kept and child
 * frames queued until none is left.
 */
const walkTree = Effect.fnUntraced(function* (
  start: Pick<Listed, "settings"> & { readonly root: DescendFrame }
): Effect.fn.Return<ReadonlyArray<string>, DescendError, FileSystem.FileSystem | Path.Path> {
  const { settings } = start
  const results: Array<string> = []
  const frames: Array<DescendFrame> = [start.root]
  for (const frame of walkFrames(frames)) {
    const entries = yield* readEntries({ settings, frame })
    if (O.isNone(entries)) continue
    const outcomes = yield* Effect.forEach(entries.value, (entry) => classifyEntry({ settings, frame, entry }), {
      concurrency: ENTRY_CONCURRENCY
    })
    const collected = collectOutcomes(outcomes)
    for (const file of collected.results) results.push(file)
    for (const child of collected.frames) frames.push(child)
  }
  return results
})

/**
 * Expand a compiled glob pattern against the filesystem, returning matching file paths relative to `cwd` (POSIX
 * separators), sorted by relative path.
 *
 * **Details**
 *
 * A literal pattern (one that names a single path, `GlobPattern.literalPath`) fast-paths to a single stat: the result
 * is that path when it resolves to a file, `[]` otherwise. Any other pattern walks from its literal directory prefix
 * (`GlobPattern.enumerationPrefix`); a negated pattern can match paths outside that prefix, so it walks from `cwd`
 * itself. A missing base directory is an empty result, as is any pattern that lexically climbs above `cwd` through
 * `..` segments. Stat failures are skipped by default; `onStatError: "Fail"` keeps non-`NotFound` failures as
 * `"StatFailed"` with the original cause. An unreadable directory mid-walk (under the default `onUnreadable: "Fail"`)
 * or a walk past `maxDepth` also fails, typed as {@link DescendError}.
 *
 * Only files match. A symlink counts when it stat-resolves to a file; a symlinked directory is never descended into
 * by default, unless `followSymlinks: true` asks for it. Then a directory is a cycle only when its real path is
 * already an ancestor of the current branch, so sibling links resolving to the same target both enumerate. A link
 * whose real path cannot be resolved is never entered, and a resolution failure other than `NotFound` is an
 * unreadable directory under `onUnreadable`. A directory that vanishes between its parent's listing and its own read
 * reads as empty. A directory is entered only when the pattern could still match below it
 * (`GlobPattern.mayMatchBelow`), and an entry the pattern can neither match nor descend through costs no `stat`.
 *
 * The descent is a worklist, not a recursion, so it cannot overflow the stack. `maxDepth` must be a positive integer:
 * anything else is a defect, never a silently empty result.
 *
 * Passing `onUnreadable: "Record"` resolves to a {@link DescendResult} instead: the matched files plus each unreadable
 * directory and its cause.
 *
 * **Example** (Expand a compiled glob pattern)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { GlobPattern } from "@beep/glob/GlobPattern"
 * import { descend } from "@beep/walker/Descend"
 *
 * const program = Effect.gen(function* () {
 *   const pattern = yield* GlobPattern.compile("src/*.ts")
 *   return yield* descend(pattern, { cwd: "/repo" })
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category programs
 */
export const descend: {
  /**
   * Data-first, record mode: the pattern, then options whose `onUnreadable` is `"Record"`.
   *
   * **Example** (Record unreadable directories)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GlobPattern } from "@beep/glob/GlobPattern"
   * import { descend } from "@beep/walker/Descend"
   *
   * const program = Effect.flatMap(GlobPattern.compile("**\/*.ts"), (pattern) =>
   *   descend(pattern, { cwd: "/repo", onUnreadable: "Record" })
   * )
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    pattern: GlobPattern,
    options: DescendRecordOptions.Encoded
  ): Effect.Effect<DescendResult, DescendError, FileSystem.FileSystem | Path.Path>
  /**
   * Data-first: the pattern, then the options.
   *
   * **Example** (Expand a pattern)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GlobPattern } from "@beep/glob/GlobPattern"
   * import { descend } from "@beep/walker/Descend"
   *
   * const program = Effect.flatMap(GlobPattern.compile("src/*.ts"), (pattern) => descend(pattern, { cwd: "/repo" }))
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    pattern: GlobPattern,
    options: DescendOptions.Encoded
  ): Effect.Effect<ReadonlyArray<string>, DescendError, FileSystem.FileSystem | Path.Path>
  /**
   * Data-last, record mode: the options first, the pattern after.
   *
   * **Example** (Record unreadable directories in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GlobPattern } from "@beep/glob/GlobPattern"
   * import { descend } from "@beep/walker/Descend"
   *
   * const program = Effect.flatMap(GlobPattern.compile("**\/*.ts"), descend({ cwd: "/repo", onUnreadable: "Record" }))
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    options: DescendRecordOptions.Encoded
  ): (pattern: GlobPattern) => Effect.Effect<DescendResult, DescendError, FileSystem.FileSystem | Path.Path>
  /**
   * Data-last: the options first, the pattern after.
   *
   * **Example** (Expand a pattern in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GlobPattern } from "@beep/glob/GlobPattern"
   * import { descend } from "@beep/walker/Descend"
   *
   * const program = Effect.flatMap(GlobPattern.compile("src/*.ts"), descend({ cwd: "/repo" }))
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    options: DescendOptions.Encoded
  ): (pattern: GlobPattern) => Effect.Effect<ReadonlyArray<string>, DescendError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  Effect.fn("Walker.descend")(function* (
    pattern: GlobPattern,
    options: DescendAnyOptions
  ): Effect.fn.Return<ReadonlyArray<string> | DescendResult, DescendError, FileSystem.FileSystem | Path.Path> {
    const settings = yield* settingsOf({ pattern, options })
    if (!S.is(DepthCap)(settings.maxDepth)) {
      return yield* Effect.die(
        DescendDefect.make({
          message: `Walker.descend: maxDepth must be a positive integer, received ${settings.maxDepth}`
        })
      )
    }
    const literal = pattern.literalPath
    if (O.isSome(literal)) {
      const matches = yield* literalMatches({ settings, relative: literal.value })
      return finish(settings)(matches)
    }
    const root = yield* resolveBase(settings)
    if (O.isNone(root)) return finish(settings)(A.empty())
    const results = yield* walkTree({ settings, root: root.value })
    return finish(settings)(A.sort(results, Order.String))
  })
)
