/**
 * Resolvers that find a config file: an explicit path, a fixed directory, an upward walk, the git or workspace root,
 * and the system config root. Each reports what matched and which candidates it checked.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { UnknownValue } from "@beep/schema/Wire"
import { HostProcessPlatform } from "@beep/utils/HostProcess"
import { Walker } from "@beep/walker/Walker"

import { $I } from "./internal/identity.ts"

/**
 * How a resolver found a config file, not merely where.
 *
 * **Details**
 *
 * `path` is always present; the rest describe the candidate that matched and are populated only when the resolver
 * knows them. `dir` is the anchor: the directory the candidate was resolved against (the ancestor `upwardWalk` stopped
 * at, the root `gitRoot` or `workspaceRoot` found, `staticDir`'s `dir`). `subpath` and `filename` are the `subpaths`
 * and `filenames` entries that matched, exactly as the caller spelled them.
 *
 * **Example** (Build a match in a hand-written resolver)
 *
 * ```ts
 * import { ConfigMatch } from "@beep/config-file/ConfigResolver"
 *
 * const match = ConfigMatch.make({ path: "/repo/.apprc", dir: "/repo", filename: ".apprc" })
 * match.dir // => "/repo"
 * ```
 *
 * @see {@link ConfigMatch.Encoded} for fields such as `dir` and `filename`
 * @category models
 */
export class ConfigMatch extends S.Opaque<ConfigMatch, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The directory the matching candidate was resolved against, when the resolver has one."
      })
    ),
    filename: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The filenames or filename entry that matched, when the resolver takes one." })
    ),
    path: S.String.pipe(S.annotateKey({ description: "The filesystem path that matched." })),
    subpath: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The subpaths entry that matched, when the resolver takes subpaths." })
    )
  }).pipe($I.annotate("ConfigMatch", { description: "How a resolver found a config file, not merely where." }))
) {
  static readonly is = S.is(ConfigMatch)
}

export declare namespace ConfigMatch {
  /**
   * `ConfigMatch` as it is encoded.
   *
   * @see {@link ConfigMatch} for the schema that checks fields such as `dir` and `filename`
   * @category models
   */
  export interface Encoded {
    readonly dir?: string
    readonly filename?: string
    readonly path: string
    readonly subpath?: string
  }
}

/**
 * The full report of one resolver lookup: what matched, and what was checked.
 *
 * **Details**
 *
 * `probed` carries the candidate paths the resolver actually asked the filesystem about, in probe order: for
 * `upwardWalk`, the prefix of its directory-major candidate list ending at the match, or the full list when nothing
 * matched. It is empty when the lookup produced no candidate to report (no root found, a platform short-circuit, or a
 * filesystem failure absorbed across the whole probe). {@link ConfigMatch} says which candidate won and where it
 * anchored; `probed` says what lost, and where the search looked.
 *
 * **Example** (Report a lookup that found nothing)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { ConfigProbe } from "@beep/config-file/ConfigResolver"
 *
 * const probe = ConfigProbe.make({ match: O.none(), probed: ["/repo/a/.apprc", "/repo/.apprc"] })
 * probe.probed.length // => 2
 * ```
 *
 * @see {@link ConfigProbe.Encoded} for the `match` and `probed` fields
 * @category models
 */
export class ConfigProbe extends S.Opaque<ConfigProbe, { readonly brand: unique symbol }>()(
  S.Struct({
    match: S.Option(ConfigMatch).pipe(S.annotateKey({ description: "The match, when a candidate existed on disk." })),
    probed: S.Array(S.String).pipe(S.annotateKey({ description: "Candidate paths checked on disk, in probe order." }))
  }).pipe(
    $I.annotate("ConfigProbe", {
      description: "The full report of one resolver lookup: what matched, and what was checked."
    })
  )
) {
  static readonly is = S.is(ConfigProbe)
}

export declare namespace ConfigProbe {
  /**
   * `ConfigProbe` as it is encoded.
   *
   * @see {@link ConfigProbe} for the schema that checks the `match` and `probed` fields
   * @category models
   */
  export interface Encoded {
    readonly match: O.Option<ConfigMatch.Encoded>
    readonly probed: ReadonlyArray<string>
  }
}

export interface ConfigResolver<R = never> {
  /** The resolver's name, reported in `searched` lists, events and `ConfigSource.resolver`. */
  readonly name: string
  /** Look up the config file's path: `Option.some(path)` when found, `Option.none()` otherwise. */
  readonly resolve: Effect.Effect<O.Option<string>, never, R>
  /** The same lookup, reporting how the file was found rather than only where. */
  readonly resolveMatch?: Effect.Effect<O.Option<ConfigMatch>, never, R>
  /** The same lookup, additionally reporting every candidate path actually checked on disk, in probe order. */
  readonly resolveProbe?: Effect.Effect<ConfigProbe, never, R>
}

/**
 * Options for `ConfigResolver.upwardWalk`.
 *
 * **Details**
 *
 * Exactly one of `filename` and `filenames` is given. `filename` is the one-name form; `filenames` is the
 * per-directory candidate list: every name is probed at each ancestor before the walk ascends, which is the
 * "config-dir" convention (a dotted name, then the plain name, then the name inside a dot-config folder, all at one
 * level) that separate `upwardWalk` entries cannot express, because the chain exhausts one resolver to the filesystem
 * root before starting the next. A `filenames` entry may itself carry a relative directory, such as the dot-config
 * folder.
 *
 * `cwd` is where the walk starts (the process cwd when left out), `stopAt` an absolute ceiling the walk stops at,
 * inclusive, `subpaths` the directories probed under each ancestor, in order (`["."]` when left out), and `name` the
 * resolver's reported name (`"walk"` when left out).
 *
 * **Gotchas**
 *
 * Two `upwardWalk` entries in one chain otherwise both report `"walk"`, so `ConfigSource.resolver` cannot tell them
 * apart. Pass a distinct `name` per call, or read `ConfigSource.match`, which identifies the matching candidate rather
 * than the resolver.
 *
 * @category models
 */
export type UpwardWalkOptions =
  | {
      readonly filename: string
      readonly filenames?: undefined
      readonly cwd?: string
      readonly stopAt?: string
      readonly subpaths?: ReadonlyArray<string>
      readonly name?: string
    }
  | {
      readonly filenames: ReadonlyArray<string>
      readonly filename?: undefined
      readonly cwd?: string
      readonly stopAt?: string
      readonly subpaths?: ReadonlyArray<string>
      readonly name?: string
    }

/**
 * Options for the root-anchored resolvers, `ConfigResolver.gitRoot` and `ConfigResolver.workspaceRoot`.
 *
 * **Details**
 *
 * `cwd` is where the ascent to the root starts (the process cwd when left out), and `subpaths` the directories probed
 * under the root, in order (`["."]` when left out).
 *
 * @category models
 */
export interface RootAnchoredOptions {
  readonly filename: string
  readonly cwd?: string
  readonly subpaths?: ReadonlyArray<string>
}

/**
 * Options for `ConfigResolver.staticDir`.
 *
 * @category models
 */
export interface StaticDirOptions {
  readonly dir: string
  readonly filename: string
}

/**
 * Options for `ConfigResolver.systemEtc`; `dir` replaces the system config root, `/etc`.
 *
 * @category models
 */
export interface SystemEtcOptions {
  readonly app: string
  readonly filename: string
  readonly dir?: string
}

type ResolverRequirements = FileSystem.FileSystem | Path.Path

type RootPredicate = (dir: string) => Effect.Effect<boolean, PlatformError.PlatformError, ResolverRequirements>

/** A probe built from a match given in its encoded form and the candidates checked. */
const probeOf: {
  (match: O.Option<ConfigMatch.Encoded>, probed: ReadonlyArray<string>): ConfigProbe
  (probed: ReadonlyArray<string>): (match: O.Option<ConfigMatch.Encoded>) => ConfigProbe
} = dual(2, (match: O.Option<ConfigMatch.Encoded>, probed: ReadonlyArray<string>): ConfigProbe =>
  ConfigProbe.make({ match: O.map(match, (given) => ConfigMatch.make(given)), probed })
)

/** A probe that matched nothing and checked nothing. */
const emptyProbe = (): ConfigProbe => probeOf(O.none(), [])

/** The given subpaths, or the anchor directory alone. */
const subpathsOf = (given: O.Option<ReadonlyArray<string>>): ReadonlyArray<string> =>
  O.isSome(given) ? given.value : ["."]

/** The subpath key of a match, present only when the caller gave subpaths. */
const subpathKey = (request: {
  readonly given: O.Option<ReadonlyArray<string>>
  readonly sub: string
}): { readonly subpath?: string } => (O.isSome(request.given) ? { subpath: request.sub } : {})

/** The process working directory, when the host has one. */
const processCwd = (): O.Option<string> =>
  O.flatMapNullishOr(O.fromUndefinedOr<{ readonly cwd?: () => string }>(globalThis.process), (host) => host.cwd?.())

/** Where a walk starts: the given directory, else the process cwd, else the filesystem root. */
const cwdOf = (given: string | undefined): string => {
  const start = O.orElse(O.fromUndefinedOr(given), processCwd)
  return O.isSome(start) ? start.value : "/"
}

/** The first existing candidate, and the candidates checked through it. */
interface FirstExisting {
  readonly found: O.Option<string>
  readonly probed: ReadonlyArray<string>
}

/** Probes `paths` in order and reports the first that exists, with the candidates checked through it. */
const firstExisting = Effect.fnUntraced(function* (
  paths: ReadonlyArray<string>
): Effect.fn.Return<FirstExisting, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const found = yield* Walker.firstMatch(paths, (candidate) => fs.exists(candidate))
  const checkedThroughMatch = found.pipe(
    O.flatMap((target) => A.findFirstIndex(paths, (candidate) => candidate === target)),
    O.match({ onNone: () => paths, onSome: (index) => A.take(paths, index + 1) })
  )
  return { found, probed: checkedThroughMatch }
})

/** A resolver whose `resolve` and `resolveMatch` are derived from its `resolveProbe`. */
const fromProbe: {
  <R>(name: string, resolveProbe: Effect.Effect<ConfigProbe, never, R>): ConfigResolver<R>
  <R>(resolveProbe: Effect.Effect<ConfigProbe, never, R>): (name: string) => ConfigResolver<R>
} = dual(2, <R>(name: string, resolveProbe: Effect.Effect<ConfigProbe, never, R>): ConfigResolver<R> => ({
  name,
  resolve: Effect.map(resolveProbe, (probe) => O.map(probe.match, (match) => match.path)),
  resolveMatch: Effect.map(resolveProbe, (probe) => probe.match),
  resolveProbe
}))

/** Absorbs every failure of a lookup into an empty probe. */
const absorb = <E, R>(effect: Effect.Effect<ConfigProbe, E, R>): Effect.Effect<ConfigProbe, never, R> =>
  Effect.orElseSucceed(effect, emptyProbe)

const explicitPath = (target: string): ConfigResolver<ResolverRequirements> =>
  fromProbe(
    "explicit",
    absorb(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const exists = yield* fs.exists(target)
        return probeOf(exists ? O.some({ path: target }) : O.none(), [target])
      })
    )
  )

const staticDir = (options: StaticDirOptions): ConfigResolver<ResolverRequirements> =>
  fromProbe(
    "static",
    absorb(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const candidate = path.join(options.dir, options.filename)
        const exists = yield* fs.exists(candidate)
        return probeOf(exists ? O.some({ path: candidate, dir: options.dir, filename: options.filename }) : O.none(), [
          candidate
        ])
      })
    )
  )

const upwardWalk = (options: UpwardWalkOptions): ConfigResolver<ResolverRequirements> => {
  const givenName = O.fromUndefinedOr(options.name)
  return fromProbe(
    O.isSome(givenName) ? givenName.value : "walk",
    Effect.gen(function* () {
      const path = yield* Path.Path
      const givenSubpaths = O.fromUndefinedOr(options.subpaths)
      const subpaths = subpathsOf(givenSubpaths)
      const filenames = A.appendAll(A.fromNullishOr(options.filename), A.flatten(A.fromNullishOr(options.filenames)))
      const ceiling = O.match(O.fromUndefinedOr(options.stopAt), {
        onNone: () => ({}),
        onSome: (stopAt) => ({ stopAt })
      })
      const dirs = yield* Walker.ascend(cwdOf(options.cwd), ceiling)
      const candidatesByAncestor = A.flatMap(dirs, (dir) =>
        A.flatMap(subpaths, (sub) =>
          A.map(filenames, (filename): ConfigMatch.Encoded => ({
            path: path.join(dir, sub, filename),
            dir,
            filename,
            ...subpathKey({ given: givenSubpaths, sub })
          }))
        )
      )
      const paths = A.map(candidatesByAncestor, (candidate) => candidate.path)
      const { found, probed } = yield* firstExisting(paths)
      const matchedCandidate = O.flatMap(found, (target) =>
        A.findFirst(candidatesByAncestor, (candidate) => candidate.path === target)
      )
      return probeOf(matchedCandidate, probed)
    })
  )
}

/** A resolver that ascends to the nearest directory `isRoot` accepts and probes its subpaths for the file. */
const rootAnchored: {
  (name: string, isRoot: RootPredicate, options: RootAnchoredOptions): ConfigResolver<ResolverRequirements>
  (isRoot: RootPredicate, options: RootAnchoredOptions): (name: string) => ConfigResolver<ResolverRequirements>
} = dual(3, (name: string, isRoot: RootPredicate, options: RootAnchoredOptions): ConfigResolver<ResolverRequirements> =>
  fromProbe(
    name,
    Effect.gen(function* () {
      const path = yield* Path.Path
      const dirs = yield* Walker.ascend(cwdOf(options.cwd))

      const root = yield* Walker.findRoot(dirs, isRoot)
      if (O.isNone(root)) return emptyProbe()

      const givenSubpaths = O.fromUndefinedOr(options.subpaths)
      const candidates = givenSubpaths.pipe(
        subpathsOf,
        A.map((sub) => ({ sub, path: path.join(root.value, sub, options.filename) }))
      )
      const { found, probed } = yield* firstExisting(A.map(candidates, (candidate) => candidate.path))
      const match = O.flatMap(found, (target) => A.findFirst(candidates, (candidate) => candidate.path === target))
      return match.pipe(
        O.map((candidate): ConfigMatch.Encoded => ({
          path: candidate.path,
          dir: root.value,
          filename: options.filename,
          ...subpathKey({ given: givenSubpaths, sub: candidate.sub })
        })),
        probeOf(probed)
      )
    })
  )
)

/** Whether `dir` holds a `.git` entry: a directory, or a file for a worktree. */
const isGitRoot: RootPredicate = Effect.fnUntraced(function* (
  dir: string
): Effect.fn.Return<boolean, PlatformError.PlatformError, ResolverRequirements> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return yield* fs.exists(path.join(dir, ".git"))
})

/** Whether `dir` holds a `pnpm-workspace.yaml`, or a `package.json` with a `workspaces` field. */
const isWorkspaceRoot: RootPredicate = Effect.fnUntraced(function* (
  dir: string
): Effect.fn.Return<boolean, PlatformError.PlatformError, ResolverRequirements> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  if (yield* fs.exists(path.join(dir, "pnpm-workspace.yaml"))) return true
  const pkgPath = path.join(dir, "package.json")
  if (!(yield* fs.exists(pkgPath))) return false
  const content = yield* fs.readFileString(pkgPath)
  const pkg = UnknownValue.FromJson.decodeUnknownResult(content)
  return Result.isSuccess(pkg) && P.isObjectKeyword(pkg.success) && "workspaces" in pkg.success
})

const gitRoot = (options: RootAnchoredOptions): ConfigResolver<ResolverRequirements> =>
  rootAnchored("git", isGitRoot, options)

const workspaceRoot = (options: RootAnchoredOptions): ConfigResolver<ResolverRequirements> =>
  rootAnchored("workspace", isWorkspaceRoot, options)

const systemEtc = (options: SystemEtcOptions): ConfigResolver<ResolverRequirements> =>
  fromProbe(
    "system",
    absorb(
      Effect.gen(function* () {
        if ((yield* HostProcessPlatform) === "win32") return emptyProbe()
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const givenBase = O.fromUndefinedOr(options.dir)
        const dir = path.join(O.isSome(givenBase) ? givenBase.value : "/etc", options.app)
        const candidate = path.join(dir, options.filename)
        const exists = yield* fs.exists(candidate)
        return probeOf(exists ? O.some({ path: candidate, dir, filename: options.filename }) : O.none(), [candidate])
      })
    )
  )

/**
 * The built-in resolvers, in the order a typical chain uses them.
 *
 * **Details**
 *
 * A resolver is one lookup strategy. `resolve` yields `Option.some(path)` when a config file is found and
 * `Option.none()` when it is not. Its error channel is `never` by contract: every filesystem failure (permission denied,
 * ENOTDIR, a broken symlink) is absorbed into `Option.none()`, so a failure on one tier never aborts the chain. Discovery
 * is best-effort on purpose.
 *
 * `R` carries the resolver's requirements. The built-ins require `FileSystem.FileSystem | Path.Path`, satisfied once by
 * the consumer's platform layer at the edge.
 *
 * `resolveMatch` and `resolveProbe` are optional, and stay optional: a hand-rolled resolver that omits them is a
 * complete `ConfigResolver`. The pipeline then falls back to `resolveMatch`, then `resolve`, reporting a bare `{ path }`
 * match and contributing nothing to `ConfigFileNotFoundError.candidates`. Every built-in implements `resolveProbe` and
 * derives the other two from it, so the three can never disagree.
 *
 * They exist because a resolver's `name` cannot identify which candidate matched once one resolver probes several
 * (`upwardWalk` with a `filenames` list, or with `subpaths`). A consumer that needs the anchor directory reads
 * {@link ConfigMatch} `dir` instead of string-matching the discovered path's tail. `probed` reports what the lookup
 * checked, not everything it could have: a short-circuiting walk lists the prefix ending at the match, and an absorbed
 * filesystem failure lists nothing.
 *
 * The built-ins:
 *
 * - `explicitPath(target)` resolves to `target` when it exists on disk: no walking, no filename convention.
 * - `staticDir({ dir, filename })` resolves `path.join(dir, filename)` when it exists on disk.
 * - `upwardWalk(options)` ascends from `cwd` (or the process cwd) toward `stopAt`, resolving the first
 *   `subpaths/filename` combination found at each level. With `filenames`, every name is probed at one ancestor before
 *   the walk ascends, so a child's second candidate still beats a parent's first.
 * - `workspaceRoot(options)` ascends from `cwd` to the nearest workspace root (a directory with a
 *   `pnpm-workspace.yaml`, or a `package.json` carrying a `workspaces` field), then resolves the first
 *   `subpaths/filename` combination found under it.
 * - `gitRoot(options)` ascends from `cwd` to the nearest git root (a directory containing a `.git` entry, a directory
 *   or a worktree's file), then resolves the first `subpaths/filename` combination found under it.
 * - `systemEtc({ app, filename, dir })` resolves `<dir>/<app>/<filename>` under the system config root (`/etc` when
 *   `dir` is left out). Always `Option.none()` on Windows, where `/etc` has no meaning; `dir` exists chiefly so a test
 *   can point at a writable directory.
 *
 * **Example** (Choose an explicit-path resolver)
 *
 * ```ts
 * import { ConfigResolver } from "@beep/config-file/ConfigResolver"
 *
 * ConfigResolver.explicitPath("/app/config.json").name // => "explicit"
 * ConfigResolver.upwardWalk({ cwd: "/app/src", filenames: [".app.json", "app.json"], name: "project" }).name // => "project"
 * ConfigResolver.systemEtc({ app: "my-app", filename: "config.json" }).name // => "system"
 * ```
 *
 * @category constructors
 */
export const ConfigResolver = {
  explicitPath,
  staticDir,
  upwardWalk,
  workspaceRoot,
  gitRoot,
  systemEtc
} as const
