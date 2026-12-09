/**
 * The option bag, platform names and globstar marker shared by the parser and the matcher. It imports neither, so the two never import each other.
 *
 * **Details**
 *
 * Ported from minimatch@10.2.5 (https://github.com/isaacs/minimatch, BlueOak-1.0.0); its notice is in the package's LICENSE.
 *
 * the shared option/type declarations extracted from upstream's
 * index.ts into a leaf module. Upstream let ast.ts and index.ts import each
 * other's types circularly; the house noImportCycles lint (error-level)
 * forbids that, so the types both sides need live here. Changes from the
 * upstream shapes: `platform` gains "posix" and is the DEFAULT (no ambient
 * process.platform detection anywhere); the deprecated allowWindowsEscape,
 * the debug flag and the nonull flag (match-list only) are dropped.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/**
 * The twelve accepted glob platforms; only win32 changes matching behavior, and posix is the default.
 *
 * **Example** (Validate target platforms)
 *
 * ```ts
 * import { Platform } from "./types.ts"
 * import * as S from "effect/Schema"
 *
 * S.is(Platform)("posix") // => true
 * S.is(Platform)("win32") // => true
 * S.is(Platform)("unknown") // => false
 * ```
 *
 * @category models
 */
export const Platform = LiteralKit([
  "posix",
  "aix",
  "android",
  "darwin",
  "freebsd",
  "haiku",
  "linux",
  "openbsd",
  "sunos",
  "win32",
  "cygwin",
  "netbsd"
]).pipe(
  $I.annotate("Platform", {
    description: "The twelve accepted glob platforms; only win32 changes matching behavior, and posix is the default."
  })
)
/**
 * @see {@link Platform} for the runtime schema of accepted platform names.
 * @category type-level
 */
export type Platform = typeof Platform.Type

export declare namespace Platform {
  /**
   * `Platform` as it is encoded.
   *
   * @category models
   */
  export type Encoded =
    | "posix"
    | "aix"
    | "android"
    | "darwin"
    | "freebsd"
    | "haiku"
    | "linux"
    | "openbsd"
    | "sunos"
    | "win32"
    | "cygwin"
    | "netbsd"
}

const optionalFlag = (description: string) => S.optionalKey(S.Boolean).pipe(S.annotateKey({ description }))

const optionalPositiveIntCapLikeAssertCap = (description: string) =>
  S.optionalKey(S.Finite.check(S.isInt(), S.isGreaterThan(0))).pipe(S.annotateKey({ description }))

/**
 * The engine option bag: upstream MinimatchOptions minus the dropped fields, caps as positive integers.
 *
 * **Details**
 *
 * The schema states the option domain. Engine entry points take the plain
 * encoded bag ({@link EngineOptionsInput}) without decoding it: validation
 * lives in the facade's GlobPatternOptions schema, and the engine only
 * hard-validates the numeric caps (assertCap) because a bad cap is a wiring
 * bug wherever it comes from — a NaN or fractional cap still dies as
 * InvalidCap at the engine rather than as a schema error.
 *
 * **Example** (Configure partial matching on POSIX paths)
 *
 * ```ts
 * import { EngineOptions } from "./types.ts"
 *
 * const options = EngineOptions.make({ platform: "posix", partial: true })
 * options.platform // => "posix"
 * options.partial // => true
 * ```
 *
 * @category models
 */
export class EngineOptions extends S.Opaque<EngineOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    braceExpandMax: optionalPositiveIntCapLikeAssertCap(
      "Max number of `{...}` patterns to expand (default and ceiling 100_000)."
    ),
    dot: optionalFlag("Allow matches that start with `.` even if the pattern does not."),
    flipNegate: optionalFlag("Invert the results of negated matches."),
    magicalBraces: optionalFlag('Consider braces to be "magic" for the purpose of hasMagic.'),
    matchBase: optionalFlag("Match patterns without slashes against the basename of a path that contains slashes."),
    maxExtglobRecursion: optionalPositiveIntCapLikeAssertCap(
      "Max depth to traverse for nested extglobs like `*(a|b|c)`."
    ),
    maxGlobstarRecursion: optionalPositiveIntCapLikeAssertCap(
      "Max number of non-adjacent `**` patterns to recursively walk down."
    ),
    nobrace: optionalFlag("Do not expand `{x,y}` style braces."),
    nocase: optionalFlag("Ignore case."),
    nocaseMagicOnly: optionalFlag("Ignore case only in wildcard patterns."),
    nocomment: optionalFlag("Do not treat patterns starting with `#` as a comment."),
    noext: optionalFlag("Do not expand extglobs like `+(a|b)`."),
    noglobstar: optionalFlag("Treat `**` the same as `*`."),
    nonegate: optionalFlag("Do not treat patterns starting with `!` as a negation."),
    optimizationLevel: S.optionalKey(S.Finite.check(S.isInt(), S.isBetween({ minimum: 0, maximum: 2 }))).pipe(
      S.annotateKey({
        description: "The level of pre-parse pattern optimization (0, 1 or 2)."
      })
    ),
    partial: optionalFlag("Compare a partial path to a pattern; present parts not contradicted by the pattern match."),
    platform: S.optionalKey(Platform).pipe(
      S.annotateKey({
        description: 'Operating system platform; defaults to "posix", never read ambiently.'
      })
    ),
    preserveMultipleSlashes: optionalFlag("Do not collapse multiple `/` into a single `/`."),
    windowsNoMagicRoot: optionalFlag(
      "In nocase mode, keep UNC or drive-letter pattern roots as strings instead of case-insensitive regular expressions."
    ),
    windowsPathsNoEscape: optionalFlag("Treat a backslash as a path separator, not an escape character.")
  }).pipe(
    $I.annotate("EngineOptions", {
      description:
        "The engine option bag: upstream MinimatchOptions minus the dropped fields, caps as positive integers."
    })
  )
) {}

export declare namespace EngineOptions {
  /**
   * `EngineOptions` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly nobrace?: boolean
    readonly nocomment?: boolean
    readonly nonegate?: boolean
    readonly noglobstar?: boolean
    readonly noext?: boolean
    readonly dot?: boolean
    readonly nocase?: boolean
    readonly nocaseMagicOnly?: boolean
    readonly magicalBraces?: boolean
    readonly matchBase?: boolean
    readonly flipNegate?: boolean
    readonly partial?: boolean
    readonly preserveMultipleSlashes?: boolean
    readonly windowsPathsNoEscape?: boolean
    readonly windowsNoMagicRoot?: boolean
    readonly optimizationLevel?: number
    readonly platform?: Platform.Encoded
    readonly braceExpandMax?: number
    readonly maxGlobstarRecursion?: number
    readonly maxExtglobRecursion?: number
  }
}

/**
 * The plain option bag accepted by the engine entry points before
 * {@link EngineOptions.make} canonicalizes it.
 *
 * **Example** (Pass plain options to the engine)
 *
 * ```ts
 * import type { EngineOptionsInput } from "./types.ts"
 *
 * const input: EngineOptionsInput = { dot: true }
 * input.dot // => true
 * ```
 *
 * @see {@link EngineOptions} for the schema that owns these fields.
 * @category type-level
 */
export type EngineOptionsInput = EngineOptions.Encoded

/**
 * A compiled part regexp carrying its source and original glob text.
 *
 * @category type-level
 */
export type MMRegExp = RegExp & {
  _src?: string
  _glob?: string
  /** Owner-local non-backtracking evaluator for repeated extglobs. */
  _matchSegment?: (candidate: string) => boolean
}

/**
 * Identifies a globstar segment in a compiled pattern set.
 *
 * **Example** (Inspect the globstar marker)
 *
 * ```ts
 * import { GLOBSTAR } from "./types.ts"
 *
 * typeof GLOBSTAR // => "symbol"
 * GLOBSTAR.description // => "globstar **"
 * ```
 *
 * @category symbols
 */
export const GLOBSTAR: unique symbol = Symbol("globstar **")

/**
 * Describes a successfully parsed segment: literal text, a compiled regexp,
 * or the globstar marker.
 *
 * @see {@link ParseReturn} for the result type that also represents parsing failure.
 * @category type-level
 */
export type ParseReturnFiltered = string | MMRegExp | typeof GLOBSTAR
/**
 * Describes a parsed pattern segment, with `false` indicating parsing failure.
 *
 * @see {@link ParseReturnFiltered} for the successful segment representations.
 * @category type-level
 */
export type ParseReturn = ParseReturnFiltered | false
