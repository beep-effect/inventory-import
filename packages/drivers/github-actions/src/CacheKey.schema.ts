/**
 * A GitHub Actions cache key and the restore-key ladder that goes with it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { GlobSet } from "@beep/glob/GlobSet"
import { FileType } from "@beep/schema/FileType"
import { descend } from "@beep/walker/Descend"

import { sha256, sha256Hex } from "./internal/digest.ts"
import { escapesRoot, statIfPresent } from "./internal/fsProbe.ts"
import { $I } from "./internal/identity.ts"

/**
 * A digest length outside the SHA-256 output range was requested.
 *
 * **Example** (Describe an invalid digest length)
 *
 * ```ts
 * import { InvalidDigestLengthError } from "@beep/github-actions/CacheKey"
 *
 * InvalidDigestLengthError.make({ message: "Digest length must be between 1 and 64" }).message
 * // => "Digest length must be between 1 and 64"
 * ```
 *
 * @see {@link InvalidDigestLengthError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class InvalidDigestLengthError extends S.TaggedError<
  InvalidDigestLengthError,
  { readonly brand: unique symbol }
>($I.id("InvalidDigestLengthError"))(
  "InvalidDigestLengthError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Which length was asked for, and the range allowed." }))
  },
  { description: "A digest length outside the SHA-256 output range was requested." }
) {}

export declare namespace InvalidDigestLengthError {
  /**
   * {@link InvalidDigestLengthError} as it is encoded.
   *
   * @see {@link InvalidDigestLengthError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidDigestLengthError"
    readonly message: string
  }
}

/**
 * A file or directory that was going to be hashed could not be read.
 *
 * **Example** (Identify an unreadable lockfile)
 *
 * ```ts
 * import { CacheKeyReadError } from "@beep/github-actions/CacheKey"
 *
 * CacheKeyReadError.make({ path: "pnpm-lock.yaml" }).message
 * // => "Could not read \"pnpm-lock.yaml\" while deriving a cache key"
 * ```
 *
 * @see {@link CacheKeyReadError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class CacheKeyReadError extends S.TaggedError<CacheKeyReadError, { readonly brand: unique symbol }>(
  $I.id("CacheKeyReadError")
)(
  "CacheKeyReadError",
  {
    /** The path being read when it went wrong. */
    path: S.String.pipe(S.annotateKey({ description: "The path being read when it went wrong." })),
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "A file or directory that was going to be hashed could not be read." }
) {
  /**
   * Names the path that could not be read while deriving the key.
   *
   * **Example** (Name an unreadable lockfile)
   *
   * ```ts
   * import { CacheKeyReadError } from "@beep/github-actions/CacheKey"
   *
   * CacheKeyReadError.make({ path: "lock" }).message // => "Could not read \"lock\" while deriving a cache key"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Could not read "${this.path}" while deriving a cache key`
  }
}

export declare namespace CacheKeyReadError {
  /**
   * {@link CacheKeyReadError} as it is encoded.
   *
   * @see {@link CacheKeyReadError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CacheKeyReadError"
    readonly path: string
    readonly cause?: S.Json
  }
}

/**
 * A glob pattern would not compile.
 *
 * **Example** (Identify a rejected pattern)
 *
 * ```ts
 * import { CacheKeyBadPatternError } from "@beep/github-actions/CacheKey"
 *
 * CacheKeyBadPatternError.make({ pattern: "[" }).message // => "\"[\" is not a usable glob pattern"
 * ```
 *
 * @see {@link CacheKeyBadPatternError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class CacheKeyBadPatternError extends S.TaggedError<CacheKeyBadPatternError, { readonly brand: unique symbol }>(
  $I.id("CacheKeyBadPatternError")
)(
  "CacheKeyBadPatternError",
  {
    /** The pattern that would not compile. */
    pattern: S.String.pipe(S.annotateKey({ description: "The pattern that would not compile." })),
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "A glob pattern would not compile." }
) {
  /**
   * Names the glob pattern that could not be compiled.
   *
   * **Example** (Name a rejected pattern)
   *
   * ```ts
   * import { CacheKeyBadPatternError } from "@beep/github-actions/CacheKey"
   *
   * CacheKeyBadPatternError.make({ pattern: "**[" }).message // => "\"**[\" is not a usable glob pattern"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `"${this.pattern}" is not a usable glob pattern`
  }
}

export declare namespace CacheKeyBadPatternError {
  /**
   * {@link CacheKeyBadPatternError} as it is encoded.
   *
   * @see {@link CacheKeyBadPatternError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CacheKeyBadPatternError"
    readonly pattern: string
    readonly cause?: S.Json
  }
}

/**
 * Anything that can go wrong deriving a cache key from the filesystem.
 *
 * **Details**
 *
 * Key derivation is pure and total once the bytes are in hand, so the two members here are the only things that can
 * fail.
 *
 * One class per failure, rather than one class with a `reason` field: each member carries exactly the fields its own
 * message needs, so a value short a field is a compile error instead of a message reading `"undefined"`, and
 * `Effect.catchTag` can recover from one of them without catching the other.
 *
 * @category errors
 */
export type CacheKeyError = CacheKeyReadError | CacheKeyBadPatternError

// What joins segments into a key, and what every restore-key rung ends in.
const SEPARATOR = "-"

const MAX_KEY_LENGTH = 512

const Segment = S.String.check(
  S.isPattern(/^[^,\n\r]+$/u, {
    title: "SegmentPattern",
    message: "Cache key segment pattern",
    description: "A nonempty cache-key segment without commas or newline delimiters."
  })
)

const Segments = S.NonEmptyArray(Segment).check(
  S.makeFilter((values) => A.join(values, SEPARATOR).length <= MAX_KEY_LENGTH, {
    title: "SegmentsLength",
    message: `a cache key of at most ${MAX_KEY_LENGTH} characters`,
    description: "The complete cache key, including segment separators, fits GitHub's 512-character limit."
  })
)

const RestoreDepth = S.Finite.check(
  S.isInt({
    title: "RestoreDepthInteger",
    message: "Integer restore depth",
    description: "A restore-key rung keeps a whole number of leading segments."
  }),
  S.isBetween(
    { minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
    {
      title: "RestoreDepthRange",
      message: "Positive safe restore depth",
      description: "A restore depth is between one and the maximum safe integer, inclusive."
    }
  )
)

const RestoreDepths = S.Array(RestoreDepth)

// The literal includes, kept to those inside the workspace that are files on disk.
const literalMatches = Effect.fnUntraced(function* (input: {
  readonly fs: FileSystem.FileSystem
  readonly path: Path.Path
  readonly workspace: string
  readonly literals: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<string>, CacheKeyReadError> {
  const { fs, literals, path, workspace } = input
  const inside = A.filter(
    literals,
    (literal) => !escapesRoot(path, path.relative(workspace, path.join(workspace, literal)))
  )
  return yield* Effect.filter(inside, (literal) => {
    const target = path.join(workspace, literal)
    return statIfPresent(fs, target).pipe(
      Effect.mapBoth({
        onFailure: (cause) => CacheKeyReadError.make({ path: target, cause }),
        onSuccess: O.exists((info) => FileType.is.File(info.type))
      })
    )
  })
})

// Every file each non-negated wildcard include reaches, walked from its own literal prefix.
const wildcardMatches = Effect.fnUntraced(function* (input: {
  readonly path: Path.Path
  readonly workspace: string
  readonly wildcards: GlobSet["wildcards"]
}): Effect.fn.Return<ReadonlyArray<string>, CacheKeyReadError, FileSystem.FileSystem | Path.Path> {
  const { path, wildcards, workspace } = input
  const found = yield* Effect.forEach(
    A.filter(wildcards, (wildcard) => !wildcard.negated),
    (wildcard) =>
      descend(wildcard, { cwd: workspace, prune: [], followSymlinks: true }).pipe(
        Effect.mapError((cause) => CacheKeyReadError.make({ path: path.join(workspace, cause.path), cause }))
      ),
    { concurrency: 1 }
  )
  return A.flatten(found)
})

/**
 * A GitHub Actions cache key and the restore-key ladder that goes with it.
 *
 * **Gotchas**
 *
 * The ladder is the part every consumer re-derives and gets subtly wrong. A restore key is a prefix match on GitHub's
 * side, so `Linux-pnpm` would also match `Linux-pnpm-store-…` from an unrelated cache; every rung here therefore ends
 * in the separator. Deriving the rungs from the segments makes the primary key and its fallbacks impossible to drift
 * apart, which is the failure that produces a cache that never hits and never says why.
 *
 * By default every prefix is a rung. When some segments must never be dropped (a rung without a version digest
 * resurrects stale cross-version caches), give the key an explicit ladder policy with
 * {@link CacheKey.withRestoreDepths}, or none at all with {@link CacheKey.withoutRestoreKeys}, instead of bypassing
 * the typed key.
 *
 * Hyphens separate key segments so prefix-based restore keys stop at meaningful boundaries, matching published
 * Actions recipes. Commas and newlines are refused inside a segment because the runner uses them to split the
 * restore-key list.
 *
 * **Example** (Build a cache key with a restore-key ladder)
 *
 * ```ts
 * import { CacheKey } from "@beep/github-actions/CacheKey"
 *
 * CacheKey.of("Linux", "pnpm-store", "abc123").restoreKeys // => ["Linux-pnpm-store-", "Linux-"]
 * ```
 *
 * @see {@link CacheKey.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CacheKey extends S.Class<CacheKey, { readonly brand: unique symbol }>($I.id("CacheKey"))(
  S.Struct({
    /** The components, most general first. */
    segments: Segments,
    /**
     * The explicit ladder policy, when one was given: how many leading segments each rung keeps, in the order the
     * rungs are tried. Absent for the default every-prefix ladder; empty for no ladder at all (exact-match-only). See
     * {@link CacheKey.withRestoreDepths} and {@link CacheKey.withoutRestoreKeys}.
     */
    restoreDepths: S.optionalKey(RestoreDepths)
  }).check(
    // effect renders a check's `message` annotation as the issue message, ahead of any string the predicate returns,
    // so the described text lives there.
    S.makeFilter(
      (key) =>
        P.isUndefined(key.restoreDepths) || A.every(key.restoreDepths, (depth) => depth <= key.segments.length - 1),
      {
        title: "RestoreDepthWithinSegments",
        message:
          "every restore depth must be between 1 and segments.length - 1 — a rung keeping every segment would just repeat the primary key",
        description: "Each explicit restore depth keeps fewer segments than the primary cache key."
      }
    )
  ),
  { description: "A GitHub Actions cache key and the restore-key ladder that goes with it." }
) {
  /**
   * The primary key: every segment, joined.
   *
   * **Example** (Read the primary cache key)
   *
   * ```ts
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * CacheKey.of("Linux", "pnpm-store", "abc123").key // => "Linux-pnpm-store-abc123"
   * ```
   *
   * @category getters
   */
  get key(): string {
    return A.join(this.segments, SEPARATOR)
  }

  /**
   * The restore keys, most specific first.
   *
   * **Gotchas**
   *
   * By default each rung drops the last segment and keeps the trailing separator, so a three-segment key falls back
   * to two prefixes and a one-segment key falls back to nothing: there is no rung that would match every cache in the
   * repository.
   *
   * The default ladder is every prefix, which is wrong for a key whose later segments must never be dropped alone: a
   * `platform-arch-versionHash-branchHash-lockfileHash` key derives rungs without the version digest, and those
   * resurrect stale cross-version caches. A key built with {@link CacheKey.withRestoreDepths} carries its own ladder
   * instead, and this getter answers exactly that ladder, so `ActionCache.restore` picks the policy up through the
   * same typed-key path, no hand-built restore-key list required. An empty policy
   * ({@link CacheKey.withoutRestoreKeys}) answers no rungs at all: only absence selects the default ladder, so "none"
   * is never mistaken for "every prefix".
   *
   * **Example** (Read fallback prefixes)
   *
   * ```ts
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * CacheKey.of("Linux", "pnpm-store", "abc123").restoreKeys // => ["Linux-pnpm-store-", "Linux-"]
   * ```
   *
   * @category getters
   */
  get restoreKeys(): ReadonlyArray<string> {
    const segments = this.segments
    const rung = (length: number): string => `${A.join(A.take(segments, length), SEPARATOR)}${SEPARATOR}`
    if (P.isNotUndefined(this.restoreDepths)) {
      return A.map(this.restoreDepths, rung)
    }
    const shorter = A.length(segments) - 1
    return A.map(
      A.filter(A.reverse(A.range(1, Math.max(1, shorter))), (length) => length <= shorter),
      rung
    )
  }

  /**
   * A copy of this key carrying an explicit restore-key ladder policy.
   *
   * **Details**
   *
   * Each depth is the number of leading segments the rung keeps, and the rungs are emitted in exactly the order
   * given: GitHub tries restore keys in order, so the order is the policy. Descending depths (most specific first) are
   * what a fallback ladder almost always wants; that convention is recommended rather than enforced, because rung
   * ordering is the consumer's policy where commas, newlines and the length limit are the runner's protocol. A depth
   * outside `1..segments.length - 1` is refused at construction: `0` would match every cache in the repository, and
   * `segments.length` would just repeat the primary key.
   *
   * **Example** (Keep the version digest in restore-key prefixes)
   *
   * ```ts
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * CacheKey.of("Linux", "X64", "v1hash", "main", "lockhash").withRestoreDepths([4, 3]).restoreKeys
   * // => ["Linux-X64-v1hash-main-", "Linux-X64-v1hash-"]
   * ```
   *
   * @category combinators
   */
  withRestoreDepths(depths: readonly [number, ...Array<number>]): CacheKey {
    return CacheKey.make({ segments: this.segments, restoreDepths: depths })
  }

  /**
   * A copy of this key that restores from its exact key only, with no ladder.
   *
   * **Details**
   *
   * The third point in the policy space: absence of a policy means the default every-prefix ladder, so
   * exact-match-only restores (a cache-bust mode, where a stale partial hit is worse than a cold start) need their own
   * spelling. This is the same `restoreDepths` field carrying zero rungs, an honest value and not a sentinel:
   * `ActionCache.restore` sends no `restore_keys` at all, so the backend answers this key or a miss.
   *
   * **Example** (Disable restore keys for exact cache matches)
   *
   * ```ts
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * CacheKey.of("Linux", "pnpm-store", "abc123").withoutRestoreKeys().restoreKeys // => []
   * ```
   *
   * @category combinators
   */
  withoutRestoreKeys(): CacheKey {
    return CacheKey.make({ segments: this.segments, restoreDepths: [] })
  }

  /**
   * A copy of this key namespaced by `segment`: the whole key, ladder included.
   *
   * **Details**
   *
   * The cache-bust case: a run that must match nothing an unbusted run wrote, and whose own entries must be
   * invisible to unbusted runs. Both halves of that are one intent, and spelling them separately is what makes the
   * wrong version undetectable: a restore key is a prefix match, so folding the bust in after the retained prefix
   * leaves an ordinary run's rung prefix-matching busted entries. The cache still appears to work, and quietly
   * serves poisoned entries into unrelated runs.
   *
   * Two choices make this safe for every segment value, with no prefix reasoning at the call site. The segment goes
   * first, so the namespaced key shares no prefix with an unnamespaced one. And the ladder is dropped, so no rung of
   * this key can reach outside the namespace even when the segment happens to equal an ordinary leading segment,
   * which a prepend alone would not survive.
   *
   * Dropping the ladder is the safe default, not a prohibition: the segments are all still there, so a caller who
   * wants one busted run to warm from another can follow with {@link CacheKey.withRestoreDepths} and get an
   * in-namespace ladder deliberately.
   *
   * **Example** (Namespace a cache key and drop its restore ladder)
   *
   * ```ts
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * CacheKey.of("Linux", "pnpm-store", "abc123").withNamespace("bust7").key // => "bust7-Linux-pnpm-store-abc123"
   * ```
   *
   * @category combinators
   */
  withNamespace(segment: string): CacheKey {
    return CacheKey.make({ segments: A.prepend(this.segments, segment), restoreDepths: [] })
  }

  /**
   * Build a key from its segments.
   *
   * **Example** (Construct a key from ordered segments)
   *
   * ```ts
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * CacheKey.of("Linux", "pnpm-store", "abc123").key // => "Linux-pnpm-store-abc123"
   * ```
   *
   * @category constructors
   */
  static of(...segments: readonly [string, ...ReadonlyArray<string>]): CacheKey {
    return CacheKey.make({ segments })
  }

  /**
   * A branch-aware key.
   *
   * **Details**
   *
   * Ordering the segments `os → scope → branch → hash` is what makes the derived ladder do the right thing: the first
   * rung falls back to any earlier cache on this branch, and only the next one reaches across branches. The reverse
   * order would make the first fallback jump branches, which is how a feature branch ends up warming its cache from
   * `main` and never noticing its own.
   *
   * Every part is an explicit argument rather than read from the environment, so a key is reproducible outside a
   * runner and a test needs no ambient state. `os` and `hash` are left out when not given.
   *
   * **Example** (Prefer caches from the same branch)
   *
   * ```ts
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * CacheKey.forBranch({ os: "Linux", scope: "pnpm-store", branch: "main", hash: "abc123" }).restoreKeys
   * // => ["Linux-pnpm-store-main-", "Linux-pnpm-store-", "Linux-"]
   * ```
   *
   * @category constructors
   */
  static forBranch(options: {
    /** What is being cached, e.g. `"pnpm-store"`. */
    readonly scope: string
    /** The short ref, e.g. `GITHUB_REF_NAME`. */
    readonly branch: string
    /** The runner OS, e.g. `RUNNER_OS`. Included first when given. */
    readonly os?: string
    /** The content hash, e.g. from {@link CacheKey.hashFiles}. Included last when given. */
    readonly hash?: string
  }): CacheKey {
    const head = P.isUndefined(options.os)
      ? A.make(options.scope, options.branch)
      : A.make(options.os, options.scope, options.branch)
    return CacheKey.make({ segments: P.isUndefined(options.hash) ? head : A.append(head, options.hash) })
  }

  /**
   * A segment-safe short digest of a string.
   *
   * **Details**
   *
   * {@link CacheKey.hashFiles} covers file content; this covers the key segments built from non-file inputs (a sorted
   * version list, a branch name) that every compound key hashes and truncates by hand, each caller re-deciding the
   * length and the placement. One home for the derivation: SHA-256, lowercase hex, the first `length` characters.
   *
   * The answer is guaranteed to satisfy the segment grammar: lowercase hex is nonempty (for any permitted `length`)
   * and can never contain the comma or newline the restore-key protocol reserves, so the result drops straight into
   * {@link CacheKey.of} with nothing to check at the call site.
   *
   * Deterministic and pure: the same input always answers the same digest, which is the entire point of putting one
   * in a cache key. Distinct inputs are only probably distinct, as with any truncated hash; eight hex characters (32
   * bits) is the conventional balance between key legibility and collision risk for cache segments.
   *
   * A `length` outside `1..64` (or a fractional one) fails with an `InvalidDigestLengthError`: 64 is all SHA-256 has,
   * and asking for more would silently answer fewer characters than the caller believes it got.
   *
   * @category converting
   */
  static readonly digest: {
    /**
     * Data-first: the text and the number of hex characters to keep.
     *
     * **Example** (Hash a tool version list into an eight-character segment)
     *
     * ```ts
     * import * as Result from "effect/Result"
     *
     * import { CacheKey } from "@beep/github-actions/CacheKey"
     *
     * Result.getOrThrow(CacheKey.digest("abc", 8)) // => "ba7816bf"
     * ```
     */
    (input: string, length: number): Result.Result<string, InvalidDigestLengthError>
    /**
     * Data-last: the number of hex characters to keep, giving a function of the text.
     *
     * **Example** (Refuse a length SHA-256 cannot give)
     *
     * ```ts
     * import * as Result from "effect/Result"
     *
     * import { CacheKey } from "@beep/github-actions/CacheKey"
     *
     * Result.isFailure(CacheKey.digest(65)("main")) // => true
     * ```
     */
    (length: number): (input: string) => Result.Result<string, InvalidDigestLengthError>
  } = dual(2, (input: string, length: number): Result.Result<string, InvalidDigestLengthError> =>
    Number.isInteger(length) && length >= 1 && length <= 64
      ? Result.succeed(Str.slice(0, length)(sha256Hex(input)))
      : Result.fail(
          InvalidDigestLengthError.make({
            message: `A digest length must be an integer between 1 and 64, got ${length}`
          })
        )
  )

  /**
   * Hash a set of files into a single digest.
   *
   * **Details**
   *
   * Byte-compatible with `@actions/glob`'s `hashFiles`, and the three details that make it so are all easy to get
   * wrong: the paths are sorted, each file is hashed on its own, and the per-file digest is fed into the accumulator
   * as binary rather than hex. A hex-fed accumulator produces a perfectly plausible digest that simply never matches a
   * cache entry written by any other action.
   *
   * Sorting and de-duplication happen here rather than at the call site, so a caller cannot accidentally make its key
   * depend on the order it discovered files in.
   *
   * `Option.none()` for an empty set, because "nothing matched" is not a digest: it is the signal that the pattern is
   * wrong, and a caller that folds it into a key silently caches against a constant.
   *
   * **Example** (Construct a lockfile hashing effect)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * Effect.isEffect(CacheKey.hashFiles(["pnpm-lock.yaml", "package.json"])) // => true
   * ```
   *
   * @category programs
   */
  static readonly hashFiles = Effect.fn("CacheKey.hashFiles")(function* (
    files: ReadonlyArray<string>
  ): Effect.fn.Return<O.Option<string>, CacheKeyReadError, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    const ordered = A.sort(HashSet.fromIterable(files), Order.String)
    if (A.isReadonlyArrayEmpty(ordered)) {
      return O.none()
    }
    const digests = yield* Effect.forEach(
      ordered,
      (path) =>
        fs
          .readFile(path)
          .pipe(Effect.mapBoth({ onFailure: (cause) => CacheKeyReadError.make({ path, cause }), onSuccess: sha256 })),
      // The `concurrency` option is load-bearing, not a tuning knob: `Effect.forEach` defaults to `concurrency: 1`, so
      // omitting it reads every file one at a time. Bounded rather than `"unbounded"` because a pattern set can match
      // thousands of files and one fiber per file would exhaust the runner's descriptors; 8 is the width `ActionCache`
      // and `Artifact` already use for their own IO fan-out.
      { concurrency: 8 }
    )
    return O.some(sha256Hex(Uint8Array.from(A.flatMap(digests, (digest) => [...digest]))))
  })

  /**
   * Every file under `workspace` that the pattern set matches.
   *
   * **Details**
   *
   * Discovery and matching are two different jobs, and separating them is what makes this testable and correct. The
   * walk is `@beep/walker`'s `descend`, run once per include from that include's own literal prefix (a literal include
   * is one `stat`, never a walk) with nothing pruned implicitly; the matching is `@beep/glob`'s full minimatch
   * dialect, the same dialect `@actions/glob` uses, so a workflow author's `!**\/node_modules/**` behaves here exactly
   * as it does in every other cache step in the same workflow. `node:fs.globSync` would have welded the two together
   * behind one non-stubbable call and changed the dialect, and a dialect divergence surfaces as a silent cache-key
   * difference, the worst failure mode a cache key has.
   *
   * Candidates are matched by their path relative to the workspace, and a literal that climbs above it
   * (`../lockfile`) is dropped lexically: no literal reaches outside the workspace through path text. The walk is
   * another matter: under `followSymlinks` a symlinked directory whose target lives outside the workspace is
   * descended, and its files do contribute to the key, as `@actions/glob` follows links out of the tree too.
   * Directories are excluded: a directory called `notes.txt` matches `**\/*.txt` and is not a file, and hashing it
   * would fail rather than being ignored. An absent literal is a miss; any other failure to read one is a typed
   * `CacheKeyReadError`, because a key derived from an incomplete file set is wrong in a way nothing reports.
   *
   * Symlinked directories are followed (`descend` under `followSymlinks: true`), matching `@actions/glob`'s default
   * `followSymbolicLinks: true`: a file reachable only through a symlinked directory contributes to the key, and
   * `descend`'s real-path cycle guard keeps link loops finite.
   *
   * The answer is sorted, so a caller cannot make its key depend on the order the filesystem happened to report.
   *
   * **Gotchas**
   *
   * A missing workspace fails with its path; treating it as zero matches would silently create a constant cache key.
   * Explicit `!` exclusions are reapplied across the union of includes, and whole-pattern exclusions filter without
   * expanding anything. The answer is the workspace joined with each cwd-relative POSIX match, including on Windows.
   *
   * **Example** (Construct a lockfile discovery effect)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * Effect.isEffect(CacheKey.matchingFiles({ workspace: "/workspace", patterns: ["pnpm-lock.yaml"] })) // => true
   * ```
   *
   * @category programs
   */
  static readonly matchingFiles = Effect.fn("CacheKey.matchingFiles")(function* (options: {
    /** The directory to walk. Nothing outside it is ever considered. */
    readonly workspace: string
    /** Include patterns, with a leading `!` marking an exclusion. */
    readonly patterns: ReadonlyArray<string>
  }): Effect.fn.Return<ReadonlyArray<string>, CacheKeyError, FileSystem.FileSystem | Path.Path> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const { workspace } = options
    const set = yield* GlobSet.compile(options.patterns).pipe(
      Effect.mapError((cause) => CacheKeyBadPatternError.make({ pattern: cause.pattern, cause }))
    )
    yield* fs.stat(workspace).pipe(Effect.mapError((cause) => CacheKeyReadError.make({ path: workspace, cause })))

    const literals = yield* literalMatches({ fs, path, workspace, literals: set.literals })
    const wildcards = yield* wildcardMatches({ path, workspace, wildcards: set.wildcards })
    const candidates = A.appendAll(literals, wildcards)
    return A.map(
      A.sort(
        A.filter(MutableHashSet.fromIterable(candidates), (candidate) => set.matches(candidate)),
        Order.String
      ),
      (candidate) => path.join(workspace, candidate)
    )
  })

  /**
   * Hash every file under `workspace` that the pattern set matches.
   *
   * **Details**
   *
   * {@link CacheKey.matchingFiles} into {@link CacheKey.hashFiles}, which is the pairing every consumer writes by
   * hand, and the pairing whose two halves have to agree about ordering and about what counts as a file for the digest
   * to match anything anyone else computed.
   *
   * `Option.none()` when nothing matched, for the same reason `hashFiles` gives: "no files" is not a digest, it is
   * the signal that the patterns are wrong, and folding it into a key silently caches against a constant.
   *
   * **Example** (Build a cache key from matching lockfile contents)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { CacheKey } from "@beep/github-actions/CacheKey"
   *
   * const hash = CacheKey.hashMatching({
   *   workspace: "/home/runner/work/repo/repo",
   *   patterns: ["**\/pnpm-lock.yaml", "!**\/node_modules/**"]
   * })
   * Effect.isEffect(hash) // => true
   * ```
   *
   * @category programs
   */
  static readonly hashMatching = Effect.fn("CacheKey.hashMatching")(function* (options: {
    readonly workspace: string
    readonly patterns: ReadonlyArray<string>
  }): Effect.fn.Return<O.Option<string>, CacheKeyError, FileSystem.FileSystem | Path.Path> {
    const matched = yield* CacheKey.matchingFiles(options)
    return yield* CacheKey.hashFiles(matched)
  })
}

export declare namespace CacheKey {
  /**
   * {@link CacheKey} as it is encoded.
   *
   * @see {@link CacheKey} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly segments: readonly [string, ...Array<string>]
    readonly restoreDepths?: ReadonlyArray<number>
  }
}
