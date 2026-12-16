/**
 * The runner's own cache: archive a set of paths under a key and restore them in a later job.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import type * as HttpClient from "effect/http/HttpClient"
import * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { GlobPattern } from "@beep/glob/GlobPattern"
import { GlobSet } from "@beep/glob/GlobSet"
import { FileType } from "@beep/schema/FileType"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { ActionEnvironment, ActionEnvironmentShape } from "./ActionEnvironment.service.ts"
import type { BlobTransferError, FileBlobTransfer } from "./BlobTransfer.errors.ts"
import type { CacheKey } from "./CacheKey.schema.ts"
import { misconfiguredDetail, resultsBackend } from "./internal/actionsResults.ts"
import { azureFileTransfer } from "./internal/azureBlob.ts"
import { cacheServiceFor, finalizeUpload, lookupDownload, reserveUpload } from "./internal/cacheService.ts"
import { sha256Hex } from "./internal/digest.ts"
import { $I } from "./internal/identity.ts"
import { detailText, framed, statusText } from "./internal/messageText.ts"
import type { RunnerServiceRequirements } from "./internal/runnerServices.ts"
import { runnerServices } from "./internal/runnerServices.ts"
import { spawnOnce } from "./internal/spawn.ts"
import { unstubbed } from "./internal/testDouble.ts"

/**
 * Why the runner's cache failed: the backend is not reachable from here, could not be contacted, refused, `tar` would
 * not pack or unpack the paths, or the archive itself did not move.
 *
 * **Example** (Tell a refusal)
 *
 * ```ts
 * import { ActionCacheReason } from "@beep/github-actions/ActionCache"
 *
 * ActionCacheReason.is.Refused("Refused") // => true
 * ```
 *
 * @see {@link ActionCacheReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ActionCacheReason = LiteralKit([
  "Misconfigured",
  "Unreachable",
  "Refused",
  "ArchiveFailed",
  "TransferFailed"
]).pipe(
  $I.annotate("ActionCacheReason", {
    description:
      "Why the runner's cache failed: the backend is not reachable from here, could not be contacted, refused, `tar` would not pack or unpack the paths, or the archive itself did not move."
  })
)

export type ActionCacheReason = typeof ActionCacheReason.Type

export declare namespace ActionCacheReason {
  /**
   * {@link ActionCacheReason} as it is encoded.
   *
   * @see {@link ActionCacheReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Misconfigured" | "Unreachable" | "Refused" | "ArchiveFailed" | "TransferFailed"
}

/**
 * The status, detail and cause a results-backend failure records beside its reason.
 *
 * **When to use**
 *
 * Spread its fields into the fields of an error raised by a service that speaks the results backend's Twirp protocol,
 * so the cache and the artifact store describe a failed exchange the same way.
 *
 * **Example** (Read the shared field names)
 *
 * ```ts
 * import * as R from "effect/Record"
 *
 * import { BackendFailureFields } from "@beep/github-actions/ActionCache"
 *
 * R.keys(BackendFailureFields.fields) // => ["status", "detail", "cause"]
 * ```
 *
 * @see {@link BackendFailureFields.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BackendFailureFields extends S.Opaque<BackendFailureFields, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "The HTTP status, when the backend answered." })),
    detail: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "What went wrong, when the reason alone does not say." })
    ),
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  }).pipe(
    $I.annotate("BackendFailureFields", {
      description: "The status, detail and cause a results-backend failure records beside its reason."
    })
  )
) {}

export declare namespace BackendFailureFields {
  /**
   * {@link BackendFailureFields} as it is encoded.
   *
   * @see {@link BackendFailureFields} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly status?: number
    readonly detail?: string
    readonly cause?: S.Json
  }
}

/**
 * Raised when the runner's cache cannot be read or written.
 *
 * **Example** (Explain a refused cache request)
 *
 * ```ts
 * import { ActionCacheError } from "@beep/github-actions/ActionCache"
 *
 * ActionCacheError.make({ reason: "Refused", key: "build-v1", status: 403 }).message
 * // => "The Actions cache refused the request for \"build-v1\" with status 403"
 * ```
 *
 * @see {@link ActionCacheError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class ActionCacheError extends S.TaggedError<ActionCacheError, { readonly brand: unique symbol }>(
  $I.id("ActionCacheError")
)(
  "ActionCacheError",
  {
    /**
     * `Misconfigured`: the results backend is not reachable from here (see {@link ActionCache}). `Unreachable`: it
     * could not be contacted, or answered with something that is not a Twirp body. `Refused`: it answered, unhappily.
     * `ArchiveFailed`: `tar` would not pack or unpack the paths. `TransferFailed`: the archive itself did not move.
     */
    reason: ActionCacheReason.pipe(
      S.annotateKey({
        description:
          "`Misconfigured`: the results backend is not reachable from here (see ActionCache). `Unreachable`: it could not be contacted, or answered with something that is not a Twirp body. `Refused`: it answered, unhappily. `ArchiveFailed`: `tar` would not pack or unpack the paths. `TransferFailed`: the archive itself did not move."
      })
    ),
    /** The cache key involved. A stable identifier, never a value. */
    key: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The cache key involved. A stable identifier, never a value."
      })
    ),
    /** `tar`'s own complaint, which is the only useful part of an archive failure. */
    stderr: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "`tar`'s own complaint, which is the only useful part of an archive failure."
      })
    ),
    ...BackendFailureFields.fields
  },
  { description: "Raised when the runner's cache cannot be read or written." }
) {
  /**
   * Explains the failure reason with the available diagnostic fields.
   *
   * **Example** (Explain an unreachable backend)
   *
   * ```ts
   * import { ActionCacheError } from "@beep/github-actions/ActionCache"
   *
   * ActionCacheError.make({ reason: "Unreachable", key: "build-v1" }).message
   * // => "The Actions cache could not be reached for \"build-v1\""
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    const cache = "The Actions cache"
    const about = framed({ prefix: ' for "', closing: '"' })(this.key)
    const detail = detailText(this.detail)
    return ActionCacheReason.match(this.reason, {
      Misconfigured: () => `${cache} is not reachable from here${detail}`,
      Unreachable: () => `${cache} could not be reached${about}${detail}`,
      Refused: () => `${cache} refused the request${about}${statusText(this.status)}${detail}`,
      ArchiveFailed: () => `The cache archive could not be built or extracted${about}${detailText(this.stderr)}`,
      TransferFailed: () => `The cache archive did not transfer${about}`
    })
  }
}

export declare namespace ActionCacheError {
  /**
   * {@link ActionCacheError} as it is encoded.
   *
   * @see {@link ActionCacheError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ActionCacheError"
    readonly reason: ActionCacheReason.Encoded
    readonly key?: string
    readonly status?: number
    readonly detail?: string
    readonly stderr?: string
    readonly cause?: S.Json
  }
}

/**
 * A primary cache key with an explicit restore-key list, for a restore whose ladder is not a CacheKey's.
 *
 * **Details**
 *
 * A {@link CacheKey} carries its own ladder, derived from its segments; a plain string key has none. When the
 * prefixes to fall back to are written by hand (a key from elsewhere, a ladder of other caches' prefixes), this
 * names both, and a restore tries the key and then each prefix in order.
 *
 * **Example** (Restore from a hand-written ladder)
 *
 * ```ts
 * import { CacheLookup } from "@beep/github-actions/ActionCache"
 *
 * CacheLookup.make({ key: "Linux-pnpm-abc", restoreKeys: ["Linux-pnpm-", "Linux-"] }).restoreKeys
 * // => ["Linux-pnpm-", "Linux-"]
 * ```
 *
 * @see {@link CacheLookup.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CacheLookup extends S.Class<CacheLookup, { readonly brand: unique symbol }>($I.id("CacheLookup"))(
  {
    key: S.String.pipe(S.annotateKey({ description: "The primary key, tried first." })),
    restoreKeys: S.Array(S.String).pipe(
      S.annotateKey({ description: "The prefixes tried in order once the primary key misses." })
    )
  },
  {
    description:
      "A primary cache key with an explicit restore-key list, for a restore whose ladder is not a CacheKey's."
  }
) {}

export declare namespace CacheLookup {
  /**
   * {@link CacheLookup} as it is encoded.
   *
   * @see {@link CacheLookup} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly restoreKeys: ReadonlyArray<string>
  }
}

/**
 * What a restore looks up: a key with no ladder (a `string`), a {@link CacheKey} with its own ladder, or a
 * {@link CacheLookup} with a hand-written one.
 *
 * @category models
 */
export type CacheTarget = string | CacheKey | CacheLookup

/**
 * The members of the {@link ActionCache} service: `save` a set of paths under a key and `restore` them in a later job.
 *
 * @category services
 */
export interface ActionCacheShape {
  /**
   * Restore the paths (`self`) from the first entry that matches, and answer with the key that matched.
   *
   * **Details**
   *
   * `Option.none()` is a miss, not a failure: a cold cache is the normal state of a new branch. Passing a
   * {@link CacheKey} supplies its restore-key ladder automatically; passing a `string` means "this key or nothing",
   * and a {@link CacheLookup} supplies a hand-written ladder.
   *
   * `paths` only derives the entry version and must be the same literal list the save used. No glob resolution
   * happens here, because none is needed: extraction consumes no path list (the archive already names its contents),
   * and `actions/cache` likewise hashes the un-resolved list on both sides.
   *
   * **Gotchas**
   *
   * Return the matched key rather than the requested primary key: a restore-key hit is partial, and the caller needs
   * that distinction to re-save under the primary key and warm the cache.
   */
  readonly restore: {
    /**
     * Data-first: the paths and what to look up.
     *
     * **Example** (Restore a pnpm store)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionCacheShape } from "@beep/github-actions/ActionCache"
     * import { ActionCache } from "@beep/github-actions/ActionCache"
     *
     * const program = Effect.flatMap(ActionCache, (cache: ActionCacheShape) =>
     *   cache.restore(["~/.pnpm-store"], "Linux-pnpm-abc")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: ReadonlyArray<string>, key: CacheTarget): Effect.Effect<O.Option<string>, ActionCacheError>
    /**
     * Data-last: what to look up, giving a function of the paths.
     *
     * **Example** (Restore a pnpm store in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionCacheShape } from "@beep/github-actions/ActionCache"
     * import { ActionCache } from "@beep/github-actions/ActionCache"
     *
     * const program = Effect.flatMap(ActionCache, (cache: ActionCacheShape) =>
     *   cache.restore("Linux-pnpm-abc")(["~/.pnpm-store"])
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (key: CacheTarget): (self: ReadonlyArray<string>) => Effect.Effect<O.Option<string>, ActionCacheError>
  }
  /**
   * Archive the files and directories matching `paths` and store them under `key`.
   *
   * **Details**
   *
   * `paths` is a list of glob patterns, resolved with `actions/cache` parity before `tar` ever sees them: a pattern
   * may match directories (a matched directory is archived recursively, never expanded into its descendants), a
   * pattern that matches nothing (including a literal path that is not on disk) is silently dropped, and a list that
   * resolves to nothing at all fails typed rather than reserving an entry no archive will ever back. A leading `~`
   * expands to the caller's home directory, relative patterns root at `GITHUB_WORKSPACE` (falling back to the working
   * directory), and a leading `!` marks an exclusion.
   *
   * The entry version is a digest of the literal pattern list, exactly as `actions/cache` computes it (resolution
   * feeds `tar` only, never the version), so {@link ActionCacheShape.restore | restore}, which resolves nothing,
   * derives the same version from the same list for free.
   *
   * One deliberate divergence from the toolkit: where `actions/cache` re-roots every match relative to the workspace,
   * resolved paths here stay absolute and are archived with `tar -P`, so a restore puts every file back where it came
   * from regardless of the restoring step's working directory.
   *
   * A key that already exists is a success: cache entries are immutable, so another job having written it first is
   * the outcome the caller wanted.
   *
   * **Gotchas**
   *
   * Entry versions hash the caller's literal pattern list in its original order, with gzip and the upstream version
   * salt. Never sort or hash resolved paths: `actions/cache` restore does no resolution and could never reproduce such
   * a version, so sibling cache steps would miss every entry.
   *
   * Blank and `#` members are skipped, and a backslash in a pattern stays a minimatch escape. A resolved name holding
   * a line break, or a backslash off Windows, fails before tar runs. Directory symlinks are archived as links, never
   * followed, so a selected broken link is still archived.
   */
  readonly save: {
    /**
     * Data-first: the paths and the key.
     *
     * **Example** (Save a pnpm store)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionCacheShape } from "@beep/github-actions/ActionCache"
     * import { ActionCache } from "@beep/github-actions/ActionCache"
     *
     * const program = Effect.flatMap(ActionCache, (cache: ActionCacheShape) =>
     *   cache.save(["~/.pnpm-store"], "Linux-pnpm-abc")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: ReadonlyArray<string>, key: string | CacheKey): Effect.Effect<void, ActionCacheError>
    /**
     * Data-last: the key, giving a function of the paths.
     *
     * **Example** (Save a pnpm store in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionCacheShape } from "@beep/github-actions/ActionCache"
     * import { ActionCache } from "@beep/github-actions/ActionCache"
     *
     * const program = Effect.flatMap(ActionCache, (cache: ActionCacheShape) =>
     *   cache.save("Linux-pnpm-abc")(["~/.pnpm-store"])
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (key: string | CacheKey): (self: ReadonlyArray<string>) => Effect.Effect<void, ActionCacheError>
  }
}

const versionOf = (paths: ReadonlyArray<string>): string => sha256Hex(A.join(A.appendAll(paths, ["gzip", "1.0"]), "|"))

// The key tried first and the prefixes tried after it: none for a bare string, the target's own ladder otherwise.
const ladderOf = (key: CacheTarget): { readonly primary: string; readonly fallbacks: ReadonlyArray<string> } =>
  P.isString(key) ? { primary: key, fallbacks: [] } : { primary: key.key, fallbacks: key.restoreKeys }

const primaryOf = (key: string | CacheKey): string => (P.isString(key) ? key : key.key)

interface PathResolution {
  readonly env: ActionEnvironmentShape
  readonly fs: FileSystem.FileSystem
  readonly path: Path.Path
  readonly windows: boolean
}

type PathFailure = (failure: { readonly detail: string; readonly cause?: unknown }) => ActionCacheError

const pathFailure =
  (key: string): PathFailure =>
  (failure) =>
    ActionCacheError.make({ reason: "ArchiveFailed", key, ...failure })

// Platform separators to the dialect's: applied to paths this module produces, never to the caller's pattern text,
// where a backslash is minimatch's escape character.
const posixFor: {
  (value: string, windows: boolean): string
  (windows: boolean): (value: string) => string
} = dual(2, (value: string, windows: boolean): string => (windows ? Str.replaceAll("\\", "/")(value) : value))

const TrimmedPattern = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  $I.annotate("TrimmedPattern", {
    description: "A cache path pattern, or tar's stderr, without the whitespace at its edges."
  })
)

const trimEdges = (text: string): string => A.join(A.getSomes([S.decodeOption(TrimmedPattern)(text)]), "")

const cleanPatterns = (patterns: ReadonlyArray<string>): ReadonlyArray<string> =>
  pipe(
    patterns,
    A.map(trimEdges),
    A.filter((pattern) => Str.isNonEmpty(pattern) && !Str.startsWith("#")(pattern))
  )

const homeDirectory = (env: ActionEnvironmentShape): Effect.Effect<O.Option<string>> =>
  env.getOptional("HOME").pipe(Effect.filterOrElse(O.isSome, () => env.getOptional("USERPROFILE")))

// One member rooted absolutely: a leading `~` expands to the home directory with the expansion glob-escaped, and a
// relative member roots at the escaped workspace `base`, as the toolkit escapes its own (`Pattern.globEscape`): a `[`
// in a directory name is a path here, not a character class. A leading `!` (an exclusion) is kept in front of the
// rooted body.
const rootPattern = Effect.fnUntraced(function* (input: {
  readonly resolution: PathResolution
  readonly base: string
  readonly failed: PathFailure
  readonly pattern: string
}): Effect.fn.Return<string, ActionCacheError> {
  const { base, failed, pattern, resolution } = input
  const excluded = Str.startsWith("!")(pattern)
  const body = excluded ? Str.slice(1)(pattern) : pattern
  let target = body
  if (body === "~" || Str.startsWith("~/")(body)) {
    const home = yield* homeDirectory(resolution.env)
    if (O.isNone(home)) {
      return yield* failed({ detail: `cannot expand "~" in "${pattern}" — neither HOME nor USERPROFILE is set` })
    }
    target = `${GlobPattern.escape(posixFor(resolution.path.resolve(home.value), resolution.windows))}${Str.slice(1)(body)}`
  }
  const rooted = resolution.path.isAbsolute(target) ? target : `${GlobPattern.escape(base)}/${target}`
  return excluded ? `!${rooted}` : rooted
})

const isBelow: {
  (child: string, parent: string): boolean
  (parent: string): (child: string) => boolean
} = dual(2, (child: string, parent: string): boolean =>
  parent === "/" ? child !== "/" : Str.startsWith(`${parent}/`)(child)
)

const uniqueInOrder = (values: ReadonlyArray<string>): ReadonlyArray<string> => {
  const seen = MutableHashSet.empty<string>()
  return A.filter(values, (value) => {
    const fresh = !MutableHashSet.has(seen, value)
    MutableHashSet.add(seen, value)
    return fresh
  })
}

// Where to look, and where a walk is worth its cost.
//
// Search roots are the longest literal prefix of every include (the same derivation as `@actions/glob`'s search
// paths), with descendant roots folded into their ancestors so nothing is walked twice. Wildcard roots are remembered
// apart from literal ones, because only a wildcard can match below a root: a root that literals alone contributed is
// stat-and-admitted without the recursive walk (a literal `~/.pnpm-store` must not cost a full store enumeration that
// can admit nothing), while a folded-in wildcard root keeps the toolkit-parity descent for the ancestor that absorbed
// it.
const searchPlan = (
  set: GlobSet
): { readonly roots: ReadonlyArray<string>; readonly needsWalk: (root: string) => boolean } => {
  // GlobSet classifies whole-pattern negations as excludes, not wildcards, and every include was rooted, so its
  // literal prefix contains at least "/".
  const wildcardRoots = A.map(set.wildcards, ({ enumerationPrefix }) =>
    enumerationPrefix === "/" ? "/" : Str.slice(0, -1)(enumerationPrefix)
  )
  const roots = uniqueInOrder(A.appendAll(set.literals, wildcardRoots))
  return {
    roots: A.filter(roots, (root) => !A.some(roots, (other) => other !== root && isBelow(root, other))),
    needsWalk: (root) => A.some(wildcardRoots, (wildcard) => wildcard === root || isBelow(wildcard, root))
  }
}

// The candidates one search root contributes: nothing when it is not on disk, the root itself, and (only where a
// wildcard can match below it) every entry of its recursive listing.
//
// Existence is the filter: a literal that is not on disk and a pattern whose literal prefix directory is absent both
// contribute nothing, exactly as the toolkit's globber skips an ENOENT search path. `stat` follows symlinks, so a
// broken link is also nothing. A literal-only root admits itself (or not) at the stat; every deeper candidate would
// fail the set anyway, so the walk would be pure cost.
const rootCandidates = Effect.fnUntraced(function* (input: {
  readonly resolution: PathResolution
  readonly needsWalk: (root: string) => boolean
  readonly failed: PathFailure
  readonly root: string
}): Effect.fn.Return<ReadonlyArray<string>, ActionCacheError> {
  const { failed, needsWalk, resolution, root } = input
  const info = yield* resolution.fs.stat(root).pipe(Effect.option)
  if (O.isNone(info)) {
    return []
  }
  if (!FileType.is.Directory(info.value.type) || !needsWalk(root)) {
    return [root]
  }
  const entries = yield* resolution.fs
    .readDirectory(root, { recursive: true })
    .pipe(Effect.mapError((cause) => failed({ detail: `could not enumerate "${root}"`, cause })))
  return A.prepend(
    A.map(entries, (entry) => `${root}/${posixFor(entry, resolution.windows)}`),
    root
  )
})

const unusableCandidate: {
  (candidate: string, windows: boolean): O.Option<string>
  (windows: boolean): (candidate: string) => O.Option<string>
} = dual(2, (candidate: string, windows: boolean): O.Option<string> => {
  if (!windows && Str.includes("\\")(candidate)) {
    return O.some(`cache path contains a backslash: "${candidate}"`)
  }
  return Str.includes("\n")(candidate) || Str.includes("\r")(candidate)
    ? O.some(`cache path contains a line break: "${candidate}"`)
    : O.none()
})

// `matched` without the paths a selected real directory already covers, in resolution order.
//
// Every selected real directory is collected first, so a descendant that precedes its parent in filesystem
// enumeration is covered too. Tar stores symlinks without following them, unlike `fs.stat`: an enumerated broken link
// is a valid member whose missing target is never stat'd, and a link between a real ancestor and a path stops tar's
// recursion, so that path's explicitly selected descendants still belong.
const dropCoveredPaths = Effect.fnUntraced(function* (input: {
  readonly resolution: PathResolution
  readonly failed: PathFailure
  readonly matched: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<string>, ActionCacheError> {
  const { failed, matched, resolution } = input
  const { fs, path, windows } = resolution
  const symlinks = MutableHashSet.empty<string>()
  const checkedLinks = MutableHashSet.empty<string>()
  const isSymlink = Effect.fnUntraced(function* (candidate: string): Effect.fn.Return<boolean> {
    if (!MutableHashSet.has(checkedLinks, candidate)) {
      const link = yield* fs.readLink(candidate).pipe(Effect.option)
      MutableHashSet.add(checkedLinks, candidate)
      if (O.isSome(link)) MutableHashSet.add(symlinks, candidate)
    }
    return MutableHashSet.has(symlinks, candidate)
  })
  const directories = MutableHashSet.empty<string>()
  yield* Effect.forEach(
    matched,
    Effect.fnUntraced(function* (candidate: string): Effect.fn.Return<void, ActionCacheError> {
      if (yield* isSymlink(candidate)) return
      const info = yield* fs
        .stat(candidate)
        .pipe(Effect.mapError((cause) => failed({ detail: `could not inspect "${candidate}"`, cause })))
      if (FileType.is.Directory(info.type)) MutableHashSet.add(directories, candidate)
    }),
    { concurrency: 1, discard: true }
  )

  // Walk up from a candidate's parent: a symlinked ancestor ends the walk uncovered (its contents are not this
  // tree's), a matched directory covers the candidate, and reaching the root ends it uncovered.
  const coveredFrom = (parent: string): Effect.Effect<boolean> =>
    Effect.flatMap(isSymlink(parent), (symlink) => {
      if (symlink) return Effect.succeed(false)
      if (MutableHashSet.has(directories, parent)) return Effect.succeed(true)
      const next = posixFor(path.dirname(parent), windows)
      return next === parent ? Effect.succeed(false) : coveredFrom(next)
    })
  return yield* Effect.filter(matched, (candidate) => {
    const parent = posixFor(path.dirname(candidate), windows)
    return parent === candidate ? Effect.succeed(true) : Effect.map(coveredFrom(parent), (covered) => !covered)
  })
})

const resolvePaths = Effect.fnUntraced(function* (input: {
  readonly resolution: PathResolution
  readonly patterns: ReadonlyArray<string>
  readonly key: string
}): Effect.fn.Return<ReadonlyArray<string>, ActionCacheError> {
  const { key, patterns, resolution } = input
  const failed = pathFailure(key)
  const cleaned = cleanPatterns(patterns)
  const workspace = yield* resolution.env.getOptional("GITHUB_WORKSPACE")
  const resolved = O.match(workspace, {
    onNone: () => resolution.path.resolve("."),
    onSome: (directory) => resolution.path.resolve(directory)
  })
  const base = posixFor(resolved, resolution.windows)
  const rooted = yield* Effect.forEach(cleaned, (pattern) => rootPattern({ resolution, base, failed, pattern }), {
    concurrency: 1
  })
  const set = yield* GlobSet.compile(rooted).pipe(
    Effect.mapError((cause) => failed({ detail: `"${cause.pattern}" is not a usable glob pattern`, cause }))
  )
  const plan = searchPlan(set)
  const candidates = yield* Effect.forEach(
    plan.roots,
    (root) => rootCandidates({ resolution, needsWalk: plan.needsWalk, failed, root }),
    { concurrency: 1 }
  )
  const matched = uniqueInOrder(A.filter(A.flatten(candidates), (candidate) => set.matches(candidate)))
  if (!A.isReadonlyArrayNonEmpty(matched)) {
    return yield* failed({ detail: `no file or directory matched the cache paths: ${A.join(cleaned, ", ")}` })
  }
  const unusable = A.findFirst(matched, (candidate) => unusableCandidate(candidate, resolution.windows))
  if (O.isSome(unusable)) {
    return yield* failed({ detail: unusable.value })
  }
  return yield* dropCoveredPaths({ resolution, failed, matched })
})

const make = Effect.fn("make")(function* (
  transfer: FileBlobTransfer
): Effect.fn.Return<ActionCacheShape, never, RunnerServiceRequirements> {
  const { env, fs, http, path, spawner, windows } = yield* runnerServices

  const archiveFailed = (key: string) => (cause: unknown) =>
    ActionCacheError.make({ reason: "ArchiveFailed", key, cause })

  const backend = resultsBackend(env).pipe(
    Effect.mapError((name) =>
      ActionCacheError.make({ reason: "Misconfigured", detail: misconfiguredDetail(name, "Actions cache") })
    )
  )

  const cacheService = cacheServiceFor({ http, backend, fail: (failure) => ActionCacheError.make(failure) })

  // Run `tar` once, keeping its stderr.
  //
  // On Windows, extraction runs with `-k` so a file another process holds open is skipped rather than failing the
  // whole restore, and `tar` then exits 1 to say so, which is a warning rather than an error. Exit 2 and above stays a
  // failure on every platform. Output and exit code come from the same `spawn` handle: the spawner's convenience
  // members each spawn independently, so reading both from them would run `tar` twice.
  const tar: {
    (
      args: ReadonlyArray<string>,
      run: { readonly key: string; readonly tolerateWarnings: boolean }
    ): Effect.Effect<void, ActionCacheError>
    (run: {
      readonly key: string
      readonly tolerateWarnings: boolean
    }): (args: ReadonlyArray<string>) => Effect.Effect<void, ActionCacheError>
  } = dual(
    2,
    Effect.fn("tar")(function* (
      args: ReadonlyArray<string>,
      run: { readonly key: string; readonly tolerateWarnings: boolean }
    ): Effect.fn.Return<void, ActionCacheError> {
      const { code, output } = yield* spawnOnce(spawner, ChildProcess.make("tar", [...args])).pipe(
        Effect.mapError(archiveFailed(run.key))
      )
      if (code !== 0 && !(run.tolerateWarnings && code === 1)) {
        return yield* ActionCacheError.make({ reason: "ArchiveFailed", key: run.key, stderr: trimEdges(output) })
      }
    })
  )

  const withArchive: {
    <A>(
      key: string,
      use: (files: { readonly archive: string; readonly scratch: string }) => Effect.Effect<A, ActionCacheError>
    ): Effect.Effect<A, ActionCacheError>
    <A>(
      use: (files: { readonly archive: string; readonly scratch: string }) => Effect.Effect<A, ActionCacheError>
    ): (key: string) => Effect.Effect<A, ActionCacheError>
  } = dual(
    2,
    <A>(
      key: string,
      use: (files: { readonly archive: string; readonly scratch: string }) => Effect.Effect<A, ActionCacheError>
    ): Effect.Effect<A, ActionCacheError> =>
      Effect.acquireUseRelease(
        fs.makeTempDirectory({ prefix: "effected-cache-" }).pipe(Effect.mapError(archiveFailed(key))),
        (directory) => use({ archive: path.join(directory, "cache.tar.gz"), scratch: directory }),
        (directory) =>
          fs
            .remove(directory, { recursive: true, force: true })
            .pipe(Effect.ignore({ log: "Debug", message: "the cache scratch directory could not be removed" }))
      )
  )

  const moved = (key: string) =>
    Effect.mapError((cause: BlobTransferError) => ActionCacheError.make({ reason: "TransferFailed", key, cause }))

  const resolution: PathResolution = { fs, path, env, windows }

  const save: ActionCacheShape["save"] = dual(
    2,
    Effect.fn("ActionCache.save")(function* (
      paths: ReadonlyArray<string>,
      key: string | CacheKey
    ): Effect.fn.Return<void, ActionCacheError> {
      const primary = primaryOf(key)
      if (A.isReadonlyArrayEmpty(paths)) {
        return yield* ActionCacheError.make({
          reason: "ArchiveFailed",
          key: primary,
          detail: "no paths were given to cache"
        })
      }
      const version = versionOf(paths)
      const resolved = yield* resolvePaths({ resolution, patterns: paths, key: primary })
      yield* withArchive(
        primary,
        Effect.fnUntraced(function* (files: {
          readonly archive: string
          readonly scratch: string
        }): Effect.fn.Return<void, ActionCacheError> {
          const manifest = path.join(files.scratch, "manifest.txt")
          yield* fs
            .writeFileString(manifest, `${A.join(resolved, "\n")}\n`)
            .pipe(Effect.mapError(archiveFailed(primary)))
          yield* tar(["czPf", files.archive, "-T", manifest], { key: primary, tolerateWarnings: false })
          const size = yield* fs.stat(files.archive).pipe(Effect.mapError(archiveFailed(primary)))

          const service = cacheService(primary)
          const url = yield* reserveUpload(service, primary, version)
          if (O.isNone(url)) {
            return
          }
          yield* transfer.uploadFile(url.value, files.archive).pipe(moved(primary))
          yield* finalizeUpload(service, primary, version, size.size)
        })
      )
    })
  )

  const restore: ActionCacheShape["restore"] = dual(
    2,
    Effect.fn("ActionCache.restore")(function* (
      paths: ReadonlyArray<string>,
      key: CacheTarget
    ): Effect.fn.Return<O.Option<string>, ActionCacheError> {
      const { fallbacks, primary } = ladderOf(key)
      const hit = yield* lookupDownload(cacheService(primary), primary, fallbacks, versionOf(paths))
      if (O.isNone(hit)) {
        return O.none()
      }
      yield* withArchive(
        primary,
        Effect.fnUntraced(function* (files: {
          readonly archive: string
          readonly scratch: string
        }): Effect.fn.Return<void, ActionCacheError> {
          yield* transfer.downloadToFile(hit.value.url, files.archive).pipe(moved(primary))
          yield* tar([windows ? "xzPkf" : "xzPf", files.archive], { key: primary, tolerateWarnings: windows })
        })
      )
      const matchedKey = hit.value.matchedKey
      return O.some(P.isUndefined(matchedKey) ? primary : matchedKey)
    })
  )

  return { restore, save }
})

const dies = unstubbed("ActionCache.makeTest")

const unstubbedMembers: ActionCacheShape = {
  save: dual(2, (_paths: ReadonlyArray<string>, _key: string | CacheKey) => dies("save")),
  restore: dual(2, (_paths: ReadonlyArray<string>, _key: CacheTarget) => dies("restore"))
}

/**
 * The runner's own cache: archive a set of paths under a key, and get them back in a later job.
 *
 * **Gotchas**
 *
 * Speaks the Actions cache Twirp v2 protocol at `ACTIONS_RESULTS_URL`, which answers with a pre-signed Azure blob url
 * for the archive itself. No `@actions/cache` dependency: that package alone brings a dependency tree larger than
 * this one.
 *
 * Only reachable from a `uses:` step. The runner injects `ACTIONS_RESULTS_URL` and `ACTIONS_RUNTIME_TOKEN` into action
 * execution contexts and not into `run:` shell steps, so the identical code fails as `Misconfigured` when a workflow
 * invokes its built entry with `node`. The failure names the absent variable, because nothing else distinguishes
 * the two cases.
 *
 * **Example** (Restore a pnpm store and save on a cache miss)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import type { ActionCacheShape } from "@beep/github-actions/ActionCache"
 * import { ActionCache } from "@beep/github-actions/ActionCache"
 * import { CacheKey } from "@beep/github-actions/CacheKey"
 *
 * const program = Effect.gen(function* () {
 *   const cache: ActionCacheShape = yield* ActionCache
 *   const key = CacheKey.of("Linux", "pnpm-store", "abc123")
 *   const hit = yield* cache.restore(["~/.pnpm-store"], key)
 *   if (O.isNone(hit)) {
 *     yield* cache.save(["~/.pnpm-store"], key)
 *   }
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class ActionCache extends Context.Service<ActionCache, ActionCacheShape>()($I.id("ActionCache")) {
  /**
   * The cache, over the real Azure client and the real `tar`.
   *
   * **Example** (Select the live cache layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ActionCache } from "@beep/github-actions/ActionCache"
   *
   * Layer.isLayer(ActionCache.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<
    ActionCache,
    never,
    | ActionEnvironment
    | HttpClient.HttpClient
    | FileSystem.FileSystem
    | Path.Path
    | ChildProcessSpawner.ChildProcessSpawner
  > = Layer.effect(this, make(azureFileTransfer))

  /**
   * The cache, over a supplied transport.
   *
   * **Details**
   *
   * The protocol, the version derivation, the conflict handling and the archive are what this package owns; the
   * pre-signed `PUT` is not. Supplying the transport is what lets a test exercise all of the first group without the
   * second, and what an integration test uses to point the same protocol at a local blob endpoint.
   *
   * A parameterized layer factory mints a fresh layer per call and layers memoize by reference: bind it to a `const`
   * rather than calling it at each composition site.
   *
   * **Example** (Bind a cache layer with a supplied transport)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as Layer from "effect/Layer"
   *
   * import { ActionCache } from "@beep/github-actions/ActionCache"
   *
   * const cacheLayer = ActionCache.layerWith({
   *   uploadFile: dual(2, (_url: string, _file: string) => Effect.void),
   *   downloadToFile: dual(2, (_url: string, _file: string) => Effect.void)
   * })
   * Layer.isLayer(cacheLayer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerWith = (
    transfer: FileBlobTransfer
  ): Layer.Layer<
    ActionCache,
    never,
    | ActionEnvironment
    | HttpClient.HttpClient
    | FileSystem.FileSystem
    | Path.Path
    | ChildProcessSpawner.ChildProcessSpawner
  > => Layer.effect(ActionCache, make(transfer))

  /**
   * A test double. Unstubbed members die rather than reporting a miss.
   *
   * **Example** (Serve a cache miss in a test double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import type { CacheTarget } from "@beep/github-actions/ActionCache"
   * import { ActionCache } from "@beep/github-actions/ActionCache"
   *
   * const cache = ActionCache.makeTest({
   *   restore: dual(2, (_paths: ReadonlyArray<string>, _key: CacheTarget) => Effect.succeedNone)
   * })
   * cache.restore(["dist"], "build-v1").pipe(Effect.runSync, O.isNone) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest: (overrides?: Partial<ActionCacheShape>) => ActionCacheShape = (overrides) => ({
    ...unstubbedMembers,
    ...overrides
  })

  /**
   * {@link ActionCache.makeTest} behind `Layer.succeed`.
   *
   * **Example** (Provide a cache miss through a test layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as Layer from "effect/Layer"
   * import * as O from "effect/Option"
   *
   * import type { CacheTarget } from "@beep/github-actions/ActionCache"
   * import type { ActionCacheShape } from "@beep/github-actions/ActionCache"
   * import { ActionCache } from "@beep/github-actions/ActionCache"
   *
   * const program = Effect.flatMap(ActionCache, (cache: ActionCacheShape) => cache.restore(["dist"], "build-v1"))
   * const testLayer = ActionCache.layerTest({
   *   restore: dual(2, (_paths: ReadonlyArray<string>, _key: CacheTarget) => Effect.succeedNone)
   * })
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(testLayer)
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * task.pipe(Effect.runSync, O.isNone) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<ActionCacheShape>): Layer.Layer<ActionCache> =>
    Layer.sync(ActionCache, () => {
      const shape = ActionCache.makeTest(overrides)
      const restore: ActionCacheShape["restore"] = shape.restore
      const save: ActionCacheShape["save"] = shape.save
      return ActionCache.of({ restore, save })
    })
}
