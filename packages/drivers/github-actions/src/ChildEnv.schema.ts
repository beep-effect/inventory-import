/**
 * Child-process environments: `PATH` prepends and the platform's command-launch rules.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./internal/identity.ts"

// `PATH` in any casing: the Windows environment block compares names that way.
const PATH_KEY = /^path$/iu

/**
 * Plain-object PATH additions paired with the required environment merge flag.
 *
 * **Details**
 *
 * The environment additions {@link ChildEnv.prependPath} builds: exactly one entry, keyed by `PATH` on POSIX or the
 * base's own spelling on Windows.
 *
 * **Example** (Validate PathPrependEnv)
 *
 * ```ts
 * import { PathPrependEnv } from "@beep/github-actions/ChildEnv"
 *
 * PathPrependEnv.is(PathPrependEnv.make({ env: { PATH: "/tools" }, extendEnv: true })) // => true
 * ```
 *
 * @see {@link PathPrependEnv.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PathPrependEnv extends S.Opaque<PathPrependEnv, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The additions to hand a child, ready to merge over the parent's block. */
    env: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The additions to merge over the parent environment." })
    ),
    /**
     * Always `true`, and part of the answer on purpose: `env` without `extendEnv: true` silently replaces the child's
     * entire environment with this one entry. See {@link ChildEnv.prependPath}.
     */
    extendEnv: S.tag(true).pipe(
      S.annotateKey({ description: "Merge additions rather than replacing the child environment." })
    )
  }).pipe(
    $I.annotate("PathPrependEnv", {
      description: "Plain-object PATH additions paired with the required environment merge flag."
    })
  )
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace PathPrependEnv {
  /**
   * {@link PathPrependEnv} as it is encoded.
   *
   * @see {@link PathPrependEnv} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly env: { readonly [x: string]: string }
    readonly extendEnv: true
  }
}

/**
 * Plain-object inputs for constructing child PATH additions without ambient defaults.
 *
 * **Details**
 *
 * What {@link ChildEnv.prependPath} derives the additions from.
 *
 * **Example** (Validate PathPrependOptions)
 *
 * ```ts
 * import { PathPrependOptions } from "@beep/github-actions/ChildEnv"
 *
 * PathPrependOptions.is(PathPrependOptions.make({ base: {}, platform: "linux" })) // => true
 * ```
 *
 * @see {@link PathPrependOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PathPrependOptions extends S.Opaque<PathPrependOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * The environment the child will inherit: on a runner, `process.env`.
     *
     * **Details**
     *
     * Explicit rather than defaulted, per the package rule stated on {@link ChildEnv}, which is also what makes the
     * Windows casing branch exercisable from a test on any host.
     */
    base: S.Record(S.String, S.UndefinedOr(S.String)).pipe(
      S.annotateKey({ description: "The explicitly supplied parent environment, including undefined values." })
    ),
    /**
     * The platform the child runs on, `process.platform`-shaped. Decides the `PATH` entry delimiter: `;` on `win32`,
     * `:` everywhere else.
     */
    platform: S.String.pipe(
      S.annotateKey({ description: "The platform selecting PATH casing and its entry delimiter." })
    )
  }).pipe(
    $I.annotate("PathPrependOptions", {
      description: "Plain-object inputs for constructing child PATH additions without ambient defaults."
    })
  )
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace PathPrependOptions {
  /**
   * {@link PathPrependOptions} as it is encoded.
   *
   * @see {@link PathPrependOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly base: { readonly [x: string]: string | undefined }
    readonly platform: string
  }
}

const isWin32 = (platform: string): boolean => platform === "win32"

// The first own key spelled PATH in any casing, and `PATH` itself after every key the base holds.
const pathKeyOf = (base: Readonly<Record<string, string | undefined>>): string =>
  A.headNonEmpty(
    A.append(
      A.filter(R.keys(base), (key) => PATH_KEY.test(key)),
      "PATH"
    )
  )

const prependPath: {
  /**
   * Data-last: the options first, then the directories.
   *
   * **Example** (Prepend a directory in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { ChildEnv } from "@beep/github-actions/ChildEnv"
   *
   * pipe(["/tools"], ChildEnv.prependPath({ base: { PATH: "/usr/bin" }, platform: "linux" })).env
   * // => { PATH: "/tools:/usr/bin" }
   * ```
   */
  (options: PathPrependOptions.Encoded): (dirs: readonly [string, ...ReadonlyArray<string>]) => PathPrependEnv
  /**
   * Data-first: the directories and the options in one call.
   *
   * **Example** (Prepend a directory)
   *
   * ```ts
   * import { ChildEnv } from "@beep/github-actions/ChildEnv"
   *
   * ChildEnv.prependPath(["/tools"], { base: { PATH: "/usr/bin" }, platform: "linux" }).env
   * // => { PATH: "/tools:/usr/bin" }
   * ```
   */
  (dirs: readonly [string, ...ReadonlyArray<string>], options: PathPrependOptions.Encoded): PathPrependEnv
} = dual(
  2,
  (dirs: readonly [string, ...ReadonlyArray<string>], options: PathPrependOptions.Encoded): PathPrependEnv => {
    const windows = isWin32(options.platform)
    const delimiter = windows ? ";" : ":"
    const key = windows ? pathKeyOf(options.base) : "PATH"
    const inherited = R.get(options.base, key).pipe(
      O.flatMap(O.fromUndefinedOr),
      O.filter((value) => Str.isNonEmpty(value))
    )
    const entries = O.match(inherited, {
      onNone: (): ReadonlyArray<string> => dirs,
      onSome: (value) => A.append(dirs, value)
    })
    return PathPrependEnv.make({ env: R.singleton(key, A.join(entries, delimiter)), extendEnv: true })
  }
)

/**
 * Child-process environment construction: prepending directories to `PATH` without falling into three
 * cross-platform traps.
 *
 * **Gotchas**
 *
 * Spawning a child with directories prepended to `PATH` is one tiny concern with three sharp edges, and every one of
 * them fails silently or only on Windows:
 *
 * 1. `env` without `extendEnv: true` strips the child's environment. Core's `ChildProcess.CommandOptions.env`
 *    replaces the block unless `extendEnv` says to merge, so a bare `{ env }` costs the child everything, including
 *    the very `PATH` being extended.
 * 2. Windows spells it `Path`, and casing decides who wins. The environment block is case-insensitive on win32, and
 *    Node de-duplicates a merged block by keeping the lexicographically first spelling, an undocumented internal that
 *    happens to favour `PATH` over an inherited `Path`, and that nothing obliges Node to keep. Writing through the
 *    inherited key's own casing means never depending on it.
 * 3. `.cmd` shims need a shell since CVE-2024-27980. See {@link ChildEnv.needsShell}.
 *
 * The first two live in {@link ChildEnv.prependPath}; the third is a separate predicate because it belongs on the
 * spawn call, not in the environment.
 *
 * This class is total and pure (no service, no `R`, nothing read from the ambient process), the same species as
 * `Secret`'s statics, one concern per member.
 *
 * The package rule, stated once: ambient process state is never read behind a caller's back. `process.env`,
 * `process.arch` and `process.platform` are read by `ActionEnvironment` (once, at layer construction) and otherwise
 * taken as an argument, which is what makes every platform branch exercisable from a test on any host.
 *
 * **Example** (Build a child PATH without losing inherited entries)
 *
 * ```ts
 * import { ChildEnv } from "@beep/github-actions/ChildEnv"
 *
 * const additions = ChildEnv.prependPath(["/opt/pnpm/bin"], {
 *   base: { PATH: "/usr/bin" },
 *   platform: "linux"
 * })
 * additions.env["PATH"] // => "/opt/pnpm/bin:/usr/bin"
 * ```
 *
 * @category constructors
 */
export abstract class ChildEnv {
  /**
   * The key `base` spells `PATH` with: `Path` on a typical Windows block, `PATH` elsewhere, and `PATH` when the base
   * has no entry at all.
   *
   * **Details**
   *
   * The lookup is case-insensitive because the Windows environment block is; the answer preserves the base's own
   * casing because that is the spelling a merged block must write through (trap 2 above).
   *
   * **Example** (Preserve Windows PATH casing)
   *
   * ```ts
   * import { ChildEnv } from "@beep/github-actions/ChildEnv"
   *
   * ChildEnv.pathKeyOf({ Path: "C:\\Windows" }) // => "Path"
   * ```
   *
   * @category getters
   */
  static readonly pathKeyOf = pathKeyOf

  /**
   * The environment additions that prepend `dirs` to the child's `PATH`, paired with the `extendEnv: true` that keeps
   * them a prepend.
   *
   * **Details**
   *
   * `dirs` are joined ahead of the inherited value in the order given: order is the caller's policy, because the
   * first directory wins any name collision (a package manager's shim directory leads so it beats a runtime of the
   * same name). POSIX uses the exact `PATH` key. On Windows, the entry is written under the base's own `PATH`
   * spelling ({@link ChildEnv.pathKeyOf}), so a Windows child never receives `PATH` beside its inherited `Path`. An
   * absent or empty inherited value appends nothing: deliberately not an empty trailing entry, which both platforms
   * historically read as "the current directory".
   *
   * Two consumers, two compositions, and the difference is exactly trap 1:
   *
   * - A spawner call takes the whole pair: spread it into the command options, as in the example below, so the
   *   `extendEnv: true` that makes `env` a merge rather than a replacement cannot be forgotten.
   * - An API that already merges additions over the parent itself (`DetachedProcess.spawn`, whose `env` is
   *   documented as merged) takes `.env` alone; `extendEnv` would be meaningless there.
   *
   * On a runner, pass `{ base: process.env, platform: process.platform }`.
   *
   * **Example** (Prepend a pnpm directory to the child environment)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { ChildEnv } from "@beep/github-actions/ChildEnv"
   *
   * const additions = ChildEnv.prependPath(["/opt/hostedtoolcache/pnpm/10.13.1/x64/bin"], {
   *   base: { PATH: "/usr/bin" },
   *   platform: "linux"
   * })
   * const command = ChildProcess.make("pnpm", ["install"], {
   *   env: additions.env,
   *   extendEnv: additions.extendEnv,
   *   shell: ChildEnv.needsShell("linux")
   * })
   * command.options.extendEnv // => true
   * ```
   *
   * @category constructors
   */
  static readonly prependPath = prependPath

  /**
   * Whether a bare-name command must be launched through a shell on this platform.
   *
   * **Gotchas**
   *
   * On Windows every npm-installed tool on `PATH` is a `.cmd` batch shim, not an executable: `CreateProcess` cannot
   * run one, and since CVE-2024-27980 Node refuses to hand `.cmd`/`.bat` files to it at all unless a shell is asked
   * for, so the spawn fails at launch, before the tool ever runs. Under `shell: true`, `cmd.exe` resolves the bare
   * name off the child's `PATH` (the one {@link ChildEnv.prependPath} builds) through `PATHEXT`, where `.EXE` precedes
   * `.CMD`, so a real binary of the same name is still found first and the prepends keep working exactly as they do
   * without a shell.
   *
   * POSIX answers `false`: the direct spawn already works, and a shell would only add a quoting hazard between the
   * caller and the exit code. Note the hazard `true` carries: under a shell Node concatenates the command line rather
   * than passing an argv, so arguments must be static literals, never derived from input.
   *
   * **Example** (Choose shell launch behavior by platform)
   *
   * ```ts
   * import { ChildEnv } from "@beep/github-actions/ChildEnv"
   *
   * ChildEnv.needsShell("win32") // => true
   * ChildEnv.needsShell("linux") // => false
   * ```
   *
   * @category predicates
   */
  static readonly needsShell = isWin32
}
