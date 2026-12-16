/**
 * pnpm's native-binary packages: which `@pnpm/exe.*` target a runner needs, whether the host libc is musl, the
 * strongest digest of a Subresource Integrity string, and whether a bin target is a Node script.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Regex from "effect/RegExp"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Base64 from "effect/encoding/Base64"
import * as Hex from "effect/encoding/Hex"

/**
 * The prefix every native-binary package name carries.
 *
 * **Example** (Recognize the native package prefix)
 *
 * ```ts
 * import { PNPM_EXE_PREFIX } from "./pnpmExe.ts"
 *
 * PNPM_EXE_PREFIX // => "@pnpm/exe."
 * ```
 *
 * @category constants
 */
export const PNPM_EXE_PREFIX = "@pnpm/exe."

const PNPM_EXE_TARGETS = HashSet.fromIterable<string>([
  "linux-x64",
  "linux-arm64",
  "linux-x64-musl",
  "linux-arm64-musl",
  "linux-riscv64",
  "linux-ppc64",
  "linux-s390x",
  "darwin-x64",
  "darwin-arm64",
  "win32-x64",
  "win32-arm64",
  "freebsd-x64",
  "android-x64",
  "android-arm64"
])

/**
 * Whether two words are the same word in any casing.
 *
 * **Details**
 *
 * The runner spells its OS `Linux`, `macOS` or `Windows` and an SRI algorithm may arrive as `SHA256`; both are
 * compared to the lower-case word they stand for without rewriting either. The match folds case the same way on
 * every host, whatever its locale, so a Turkish dotless `ı` never stands for `i`.
 *
 * @category predicates
 */
export const caselessEquals: {
  /**
   * Data-last: the word, giving a predicate of the text.
   *
   * **Example** (Find an algorithm in any casing)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { caselessEquals } from "./pnpmExe.ts"
   *
   * A.some(["sha512", "sha256"], caselessEquals("SHA256")) // => true
   * ```
   */
  (word: string): (text: string) => boolean
  /**
   * Data-first: the text and the word in one call.
   *
   * **Example** (Compare a runner OS in any casing)
   *
   * ```ts
   * import { caselessEquals } from "./pnpmExe.ts"
   *
   * caselessEquals("macOS", "macos") // => true
   * caselessEquals("Linux", "windows") // => false
   * ```
   */
  (text: string, word: string): boolean
} = dual(2, (text: string, word: string): boolean => new RegExp(`^${Regex.escape(word)}$`, "iu").test(text))

const RUNNER_OS_TO_PLATFORM: ReadonlyArray<readonly [runnerOs: string, platform: string]> = [
  ["linux", "linux"],
  ["macos", "darwin"],
  ["windows", "win32"]
]

/**
 * The `@pnpm/exe.*` target for a runner platform, or `None` when pnpm publishes no native binary for it.
 *
 * **Details**
 *
 * `musl` only distinguishes on linux; an arch released for glibc alone (riscv64, ppc64, s390x) answers `None` on a
 * musl host, as pnpm's own wrapper does: the glibc binary cannot run there.
 *
 * **Gotchas**
 *
 * Detect native pnpm wrappers by optionalDependencies entries named `@pnpm/exe.*`, never by major version. pnpm 12's
 * pnpm bin is a shebang-less placeholder normally overwritten by its lifecycle script; the installer runs no
 * lifecycle scripts and must overlay the host executable itself. Older layouts retain Node entry points.
 *
 * @category converting
 */
export const pnpmExeTarget: {
  /**
   * Data-last: the arch and libc, giving a function of the runner OS.
   *
   * **Example** (Select a macOS executable in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { pnpmExeTarget } from "./pnpmExe.ts"
   *
   * pipe("macOS", pnpmExeTarget("arm64", false)) // => O.some("darwin-arm64")
   * ```
   */
  (arch: string, musl: boolean): (runnerOs: string) => O.Option<string>
  /**
   * Data-first: the runner OS, arch and libc in one call.
   *
   * **Example** (Select a Linux musl executable)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { pnpmExeTarget } from "./pnpmExe.ts"
   *
   * pnpmExeTarget("Linux", "x64", true) // => O.some("linux-x64-musl")
   * O.isNone(pnpmExeTarget("Linux", "riscv64", true)) // => true
   * ```
   */
  (runnerOs: string, arch: string, musl: boolean): O.Option<string>
} = dual(3, (runnerOs: string, arch: string, musl: boolean): O.Option<string> =>
  pipe(
    A.findFirst(RUNNER_OS_TO_PLATFORM, ([os, platform]) =>
      caselessEquals(runnerOs, os) ? O.some(platform) : O.none()
    ),
    O.map((platform) => `${platform}-${arch}${platform === "linux" && musl ? "-musl" : ""}`),
    O.filter((target) => HashSet.has(PNPM_EXE_TARGETS, target))
  )
)

/** Whether node's diagnostic report says the host runs on musl: a glibc build names its runtime, a musl one does not. */
const reportSaysMusl = (): boolean => {
  const report = process.report?.getReport()
  if (!P.hasProperty(report, "header") || !P.isObjectOrArray(report.header)) {
    return false
  }
  return (
    !P.hasProperty(report.header, "glibcVersionRuntime") ||
    P.isUndefined(report.header.glibcVersionRuntime) ||
    (P.isString(report.header.glibcVersionRuntime) && Str.isEmpty(report.header.glibcVersionRuntime))
  )
}

/**
 * Whether the HOST libc is musl, the way the wrapper's own native-binary script decides it: a glibc build of node
 * reports `glibcVersionRuntime` in its diagnostic report header, a musl build does not. Only meaningful on a linux
 * host; anything unprobeable counts as glibc, which is what every hosted runner is.
 *
 * **Details**
 *
 * `platform` is the host platform in Node's spelling; callers in Effect code pass the injected
 * `HostProcessPlatform` from `@beep/utils/HostProcess`. The libc probe runs only when it is `"linux"`.
 *
 * `process.report` is a global, not a `node:` import, so this stays inside the package's closed `node:` list.
 *
 * **Example** (Probe the host libc)
 *
 * ```ts
 * import { detectMusl } from "./pnpmExe.ts"
 *
 * detectMusl("darwin") // => false
 * ```
 *
 * @category predicates
 */
export const detectMusl = (platform: string): boolean =>
  platform === "linux" && Result.try({ try: reportSaysMusl, catch: () => false }).pipe(Result.merge)

const SRI_ALGORITHMS: ReadonlyArray<string> = ["sha512", "sha384", "sha256", "sha1"]

/** One usable entry of an SRI string: its algorithm in lower case and its digest in hex. */
const sriEntry = (entry: string): O.Option<{ readonly algorithm: string; readonly hex: string }> =>
  pipe(
    Str.indexOf("-")(entry),
    O.filter((dash) => dash > 0),
    O.flatMap((dash) =>
      O.flatMap(
        A.findFirst(SRI_ALGORITHMS, caselessEquals(Str.slice(0, dash)(entry))),
        (algorithm): O.Option<{ readonly algorithm: string; readonly hex: string }> => {
          const digest = pipe(entry, Str.slice(dash + 1), Str.replace(/\?.*$/s, ""))
          return Base64.decode(digest).pipe(
            Result.getSuccess,
            O.map((bytes) => ({ algorithm, hex: Hex.encode(bytes) }))
          )
        }
      )
    )
  )

/**
 * The strongest entry of a Subresource Integrity string (`<algo>-<base64>`, several separated by whitespace), as
 * `{ algorithm, hex }`: the spelling a corepack pin uses, so a mismatch reports both sides the same way. `None` when
 * nothing parseable is there.
 *
 * **Example** (Prefer the strongest parseable integrity entry)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { strongestSri } from "./pnpmExe.ts"
 *
 * O.map(strongestSri("sha1-YQ== sha512-Yg=="), (entry) => `${entry.algorithm}:${entry.hex}`) // => O.some("sha512:62")
 * ```
 *
 * @category converting
 */
export const strongestSri = (integrity: string): O.Option<{ readonly algorithm: string; readonly hex: string }> => {
  const entries = pipe(
    Str.split(integrity, /\s+/),
    A.filter(Str.isNonEmpty),
    A.flatMap((entry) => A.fromOption(sriEntry(entry)))
  )
  return A.findFirst(SRI_ALGORITHMS, (algorithm) => A.findFirst(entries, (entry) => entry.algorithm === algorithm))
}

/**
 * Whether a bin target is a Node script (run with `node`) rather than an executable run directly.
 *
 * **Example** (Distinguish Node scripts from native binaries)
 *
 * ```ts
 * import { isNodeScript } from "./pnpmExe.ts"
 *
 * isNodeScript("bin/pnpm.cjs") // => true
 * isNodeScript("bin/pnpm") // => false
 * ```
 *
 * @category predicates
 */
export const isNodeScript = (target: string): boolean => /\.[cm]?js$/i.test(target)
