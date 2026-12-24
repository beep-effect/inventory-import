/**
 * The GlobPattern facade: single-pattern compilation, total matching, the
 * enumerator metadata getters, the schema-validated options surface, the
 * FromString codec and the escape statics, plus GlobPatternError, the
 * package's typed failure vocabulary.
 *
 * **Details**
 *
 * Cycle firewall: this module imports the engine; the engine never imports
 * it. The engine throws raw GuardExceeded records at compile time; only this
 * facade materializes them into the typed GlobPatternError.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity, pipe } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { EXPANSION_MAX, GuardMeasurement, GuardReason } from "./GlobGuard.schema.ts"
import { Platform } from "./Platform.schema.ts"
import { escape as engineEscape } from "./internal/escape.ts"
import { $I } from "./internal/identity.ts"
import { isGuardExceeded, rethrowForeign } from "./internal/limits.ts"
import { GLOBSTAR, Minimatch } from "./internal/minimatch.ts"
import type { EngineOptionsInput, ParseReturnFiltered } from "./internal/types.ts"
import { unescape as engineUnescape } from "./internal/unescape.ts"

/**
 * Typed failure raised when a glob pattern trips a compile-time guard: over-length, brace-expansion budget exhaustion, or nesting past the depth cap. Malformed input is never a defect — this is the only failure the package's fallible boundaries (GlobPattern.compile and `GlobSet.compile`) can produce.
 *
 * **Details**
 *
 * Malformed input is never a defect — this is the only failure the
 * package's fallible boundaries ({@link GlobPattern.compile} and
 * `GlobSet.compile`) can produce.
 *
 * **Example** (Inspect a rejected pattern)
 *
 * ```ts
 * import { GlobPatternError } from "@beep/glob/GlobPattern";
 *
 * const error = GlobPatternError.make({
 *   pattern: "abc", reason: "PatternTooLong", limit: 2, actual: 3,
 * });
 * error.reason // => "PatternTooLong"
 * ```
 *
 * @see {@link GlobPatternError.Encoded} for fields such as `_tag` and `pattern`
 * @category errors
 */
export class GlobPatternError extends S.TaggedError<GlobPatternError, { readonly brand: unique symbol }>(
  $I.id("GlobPatternError")
)(
  "GlobPatternError",
  {
    /**
     * The pattern source that was rejected.
     */
    pattern: S.String.pipe(S.annotateKey({ description: "The pattern source that was rejected." })),
    /**
     * Which guard tripped: pattern length, brace-expansion budget, or nesting depth.
     */
    reason: GuardReason.pipe(
      S.annotateKey({
        description: "Which guard tripped: pattern length, brace-expansion budget, or nesting depth."
      })
    ),
    /**
     * The cap the pattern exceeded.
     */
    limit: S.Finite.pipe(S.annotateKey({ description: "The cap the pattern exceeded." })),
    /**
     * The measured value that exceeded `limit`.
     */
    actual: GuardMeasurement.pipe(
      S.annotateKey({
        description: "The measured value that exceeded `limit`, including Infinity for an overflowing expansion count."
      })
    )
  },
  {
    description:
      "Typed failure raised when a glob pattern trips a compile-time guard: over-length, brace-expansion budget exhaustion, or nesting past the depth cap. Malformed input is never a defect — this is the only failure the package's fallible boundaries (GlobPattern.compile and `GlobSet.compile`) can produce."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Reports the rejected pattern, guard reason, cap and measurement in a diagnostic message.
   *
   * **Details**
   *
   * Pattern sources longer than 64 characters are truncated to that prefix and an ellipsis.
   *
   * **Example** (Read a guard diagnostic)
   *
   * ```ts
   * import { GlobPatternError } from "@beep/glob/GlobPattern";
   *
   * const error = GlobPatternError.make({
   *   pattern: "abc", reason: "PatternTooLong", limit: 2, actual: 3,
   * });
   * error.message // => "glob pattern \"abc\" rejected: PatternTooLong (limit 2, actual 3)"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const shown = this.pattern.length > 64 ? `${Str.slice(0, 64)(this.pattern)}…` : this.pattern
    return `glob pattern ${Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(shown), identity)} rejected: ${this.reason} (limit ${this.limit}, actual ${this.actual})`
  }
}

export declare namespace GlobPatternError {
  /**
   * `GlobPatternError` as it is encoded.
   *
   * @see {@link GlobPatternError} for the schema that checks fields such as `_tag` and `pattern`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GlobPatternError"
    readonly pattern: string
    readonly reason: GuardReason.Encoded
    readonly limit: number
    readonly actual: number
  }
}

/**
 * Matching options for a glob pattern: the full minimatch options surface, schema-validated. Invalid options are a developer wiring error and throw at `make` — a defect at construction; the typed channel stays reserved for malformed patterns.
 *
 * **Details**
 *
 * `platform` is explicit and defaults to `"posix"`: the engine never reads
 * ambient process state. `braceExpandMax` is bounded above by the stock
 * budget (100,000) — caps tighten, never raise — which is what keeps a
 * GlobPattern value always defaults-compilable (see {@link GlobPattern}).
 *
 * **Gotchas**
 *
 * Invalid options are a developer wiring error and throw at `make` — a defect at
 * construction; the typed channel stays reserved for malformed patterns.
 *
 * **Example** (Match hidden paths with explicit options)
 *
 * ```ts
 * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern";
 * import * as Effect from "effect/Effect";
 *
 * const options = GlobPatternOptions.make({ dot: true });
 * const pattern = Effect.runSync(GlobPattern.compile("*", options));
 * pattern.matches(".env") // => true
 * ```
 *
 * @see {@link GlobPatternOptions.Encoded} for fields such as `nobrace` and `nocomment`
 * @category models
 */
export class GlobPatternOptions extends S.Opaque<GlobPatternOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * Do not expand `{x,y}` style braces.
     */
    nobrace: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Do not expand `{x,y}` style braces." })),
    /**
     * Do not treat a pattern starting with `#` as a comment.
     */
    nocomment: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Do not treat a pattern starting with `#` as a comment."
      })
    ),
    /**
     * Do not treat a pattern starting with `!` as a negation.
     */
    nonegate: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Do not treat a pattern starting with `!` as a negation."
      })
    ),
    /**
     * Treat `**` the same as `*`.
     */
    noglobstar: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Treat `**` the same as `*`." })),
    /**
     * Do not expand extglobs like `+(a|b)`.
     */
    noext: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Do not expand extglobs like `+(a|b)`." })),
    /**
     * Allow matches that start with `.` even if the pattern does not.
     */
    dot: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Allow matches that start with `.` even if the pattern does not."
      })
    ),
    /**
     * Match case-insensitively.
     */
    nocase: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Match case-insensitively." })),
    /**
     * Ignore case only in wildcard portions of the pattern.
     */
    nocaseMagicOnly: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Ignore case only in wildcard portions of the pattern."
      })
    ),
    /**
     * Consider braces to be "magic" for the purpose of `hasMagic`.
     */
    magicalBraces: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: 'Consider braces to be "magic" for the purpose of `hasMagic`.'
      })
    ),
    /**
     * Match a pattern without slashes against the basename of a path that contains slashes.
     */
    matchBase: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Match a pattern without slashes against the basename of a path that contains slashes."
      })
    ),
    /**
     * Invert the results of negated matches.
     */
    flipNegate: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Invert the results of negated matches." })),
    /**
     * Compare a partial path to the pattern: a path is a match as long as the parts present are not contradicted by the pattern.
     */
    partial: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "Compare a partial path to the pattern: a path is a match as long as the parts present are not contradicted by the pattern."
      })
    ),
    /**
     * Do not collapse multiple `/` into a single `/`.
     */
    preserveMultipleSlashes: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Do not collapse multiple `/` into a single `/`."
      })
    ),
    /**
     * Treat `\\` as a path separator, not an escape character.
     */
    windowsPathsNoEscape: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Treat `\\\\` as a path separator, not an escape character."
      })
    ),
    /**
     * For a pattern starting with a UNC path or drive letter in `nocase` mode, keep the root portions as strings instead of case-insensitive regular expressions.
     */
    windowsNoMagicRoot: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "For a pattern starting with a UNC path or drive letter in `nocase` mode, keep the root portions as strings instead of case-insensitive regular expressions."
      })
    ),
    /**
     * The level of pre-parse pattern optimization: `0`, `1` or `2`.
     */
    optimizationLevel: S.optionalKey(S.Finite.check(S.isInt(), S.isBetween({ minimum: 0, maximum: 2 }))).pipe(
      S.annotateKey({
        description: "The level of pre-parse pattern optimization: `0`, `1` or `2`."
      })
    ),
    /**
     * The operating system the pattern is interpreted for. Defaults to `"posix"`; only `"win32"` changes behavior, and it is never read from the ambient process.
     */
    platform: S.optionalKey(Platform).pipe(
      S.annotateKey({
        description:
          'The operating system the pattern is interpreted for. Defaults to `"posix"`; only `"win32"` changes behavior, and it is never read from the ambient process.'
      })
    ),
    /**
     * Maximum number of `{...}` expansions, from `1` to `100000` (the default and ceiling).
     */
    braceExpandMax: S.optionalKey(S.Finite.check(S.isInt(), S.isBetween({ minimum: 1, maximum: EXPANSION_MAX }))).pipe(
      S.annotateKey({
        description: "Maximum number of `{...}` expansions, from `1` to `100000` (the default and ceiling)."
      })
    ),
    /**
     * Maximum number of non-adjacent `**` segments the matcher recursively walks down.
     */
    maxGlobstarRecursion: S.optionalKey(S.Finite.check(S.isInt(), S.isGreaterThan(0))).pipe(
      S.annotateKey({
        description: "Maximum number of non-adjacent `**` segments the matcher recursively walks down."
      })
    ),
    /**
     * Maximum depth to traverse for nested extglobs like `*(a|b|c)`.
     */
    maxExtglobRecursion: S.optionalKey(S.Finite.check(S.isInt(), S.isGreaterThan(0))).pipe(
      S.annotateKey({
        description: "Maximum depth to traverse for nested extglobs like `*(a|b|c)`."
      })
    )
  }).pipe(
    $I.annotate("GlobPatternOptions", {
      description:
        "Matching options for a glob pattern: the full minimatch options surface, schema-validated. Invalid options are a developer wiring error and throw at `make` — a defect at construction; the typed channel stays reserved for malformed patterns."
    })
  )
) {}

export declare namespace GlobPatternOptions {
  /**
   * `GlobPatternOptions` as it is encoded.
   *
   * @see {@link GlobPatternOptions} for the schema that checks fields such as `nobrace` and `nocomment`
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

type EngineOptionKey = R.ReadonlyRecord.IntersectKeys<keyof GlobPatternOptions, keyof EngineOptionsInput>

const ENGINE_OPTION_KEYS: ReadonlyArray<EngineOptionKey> = [
  "nobrace",
  "nocomment",
  "nonegate",
  "noglobstar",
  "noext",
  "dot",
  "nocase",
  "nocaseMagicOnly",
  "magicalBraces",
  "matchBase",
  "flipNegate",
  "partial",
  "preserveMultipleSlashes",
  "windowsPathsNoEscape",
  "windowsNoMagicRoot",
  "optimizationLevel",
  "platform",
  "braceExpandMax",
  "maxGlobstarRecursion",
  "maxExtglobRecursion"
]

const toEngineOptions = (o?: GlobPatternOptions): EngineOptionsInput =>
  O.match(O.fromUndefinedOr(o), {
    onNone: (): EngineOptionsInput => ({}),
    onSome: (options): EngineOptionsInput => Struct.pick(options, ENGINE_OPTION_KEYS)
  })

const plainStringSegmentsBeforeFirstMagicPart = (row: ReadonlyArray<ParseReturnFiltered>): Array<string> => {
  const literals: Array<string> = []
  for (const part of row) {
    if (!P.isString(part)) break
    literals.push(part)
  }
  return literals
}

const longestCommonLeadingRun: {
  (common: Array<string>, literals: Array<string>): Array<string>
  (literals: Array<string>): (common: Array<string>) => Array<string>
} = dual(2, (common: Array<string>, literals: Array<string>): Array<string> => {
  let i = 0
  while (i < common.length && i < literals.length && common[i] === literals[i]) i++
  return A.take(common, i)
})

const compileUnderDefaultsFirstForTheValueInvariant = (source: string): Minimatch => new Minimatch(source, {})

const compilesUnderDefaultsElseGuardMessageAsValidationMessageNotBareFalse = (source: string): true | string =>
  Result.match(
    Result.try({
      try: () => new Minimatch(source, {}),
      catch: (e) => {
        if (isGuardExceeded(e)) return e.message
        return rethrowForeign(e)
      }
    }),
    { onSuccess: (): true => true, onFailure: (message) => message }
  )

/**
 * A compiled glob pattern with a total `matches(candidate)` predicate, plus the metadata a directory walker needs.
 *
 * **Details**
 *
 * The schema IS the domain class. One encoded field, `source`; the compiled
 * matcher lives in a private field the schema never encodes, built lazily for
 * `make`/decode-constructed instances and pre-warmed by
 * {@link GlobPattern.compile}.
 *
 * A GlobPattern value is ALWAYS a pattern that compiles under default options
 * — the schema check enforces it on every construction path. Options refine
 * matching; they do not admit patterns that defaults reject.
 *
 * **Example** (Construct a default-options pattern)
 *
 * ```ts
 * import { GlobPattern } from "@beep/glob/GlobPattern";
 *
 * const pattern = GlobPattern.make({ source: "src/*.ts" });
 * pattern.matches("src/index.ts") // => true
 * ```
 *
 * @see {@link GlobPattern.Encoded} for the `source` field
 * @category models
 */
export class GlobPattern extends S.Class<GlobPattern, { readonly brand: unique symbol }>($I.id("GlobPattern"))(
  S.Struct({
    source: S.String.pipe(S.annotateKey({ description: "The glob pattern source, preserved verbatim." }))
  }).check(
    S.makeFilter((v) => compilesUnderDefaultsElseGuardMessageAsValidationMessageNotBareFalse(v.source), {
      message: "compilable glob pattern",
      description: "Requires the pattern source to compile within the default length, expansion and nesting caps."
    })
  ),
  {
    description:
      "A compiled glob pattern with a total `matches(candidate)` predicate, plus the metadata a directory walker needs."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Caches the compiled matcher after the first use or explicit compilation.
   *
   * **Example** (Observe repeated matches through the cached matcher)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   * const pattern = GlobPattern.make({ source: "src/*.ts" });
   * pattern.matches("src/index.ts") // => true
   * pattern.matches("src/api.ts") // => true
   * ```
   *
   * @category models
   */
  readonly #engine = MutableRef.make(O.none<Minimatch>())
  /**
   * Retains the engine options used when this pattern was compiled.
   *
   * **Example** (Retain explicit matching options)
   *
   * ```ts
   * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern";
   * import * as Effect from "effect/Effect";
   *
   * const options = GlobPatternOptions.make({ dot: true });
   * const pattern = Effect.runSync(GlobPattern.compile("*", options));
   * pattern.matches(".env") // => true
   * ```
   *
   * @category configuration
   */
  readonly #engineOptions = MutableRef.make<EngineOptionsInput>({})

  /**
   * Returns the cached matcher, compiling it lazily for schema-constructed instances.
   *
   * **Example** (Initialize the matcher through a public predicate)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   * const pattern = GlobPattern.make({ source: "src/*.ts" });
   * pattern.matches("src/index.ts") // => true
   * ```
   *
   * @category utilities
   */
  #engineOf() {
    const cached = MutableRef.get(this.#engine)
    if (O.isSome(cached)) return cached.value
    const engine = new Minimatch(this.source, MutableRef.get(this.#engineOptions))
    MutableRef.set(this.#engine, O.some(engine))
    return engine
  }

  /**
   * Compile a pattern under the given options, synchronously — the package's
   * fallible boundary in its primitive form. Compilation is pure
   * string→predicate work with no IO, no services and no async step, so the
   * sync form is the real primitive and {@link GlobPattern.compile} is
   * derived from it.
   *
   * **Details**
   *
   * Total: never throws for pattern input. Guard trips (over-length,
   * expansion budget, nesting depth) come back as a `Result` failure holding
   * {@link GlobPatternError}; invalid *options* never reach here (they throw
   * at `GlobPatternOptions.make`, a wiring defect).
   *
   * The pattern must also compile under DEFAULT options, whatever the
   * effective options are — permissive options (say `nobrace` over a brace
   * bomb) do not admit a defaults-rejected pattern; the same typed error
   * surfaces instead.
   *
   * For synchronous call sites that cannot host an Effect — a lint-staged
   * handler, a config predicate — this removes the
   * `Effect.runSync(Effect.result(...))` escape hatch: pair it with
   * `Result.isSuccess` and read `.success` directly. Effect call sites should
   * prefer {@link GlobPattern.compile}, which carries the tracing span.
   *
   * **Example** (Compile and match a glob synchronously)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   * import * as Result from "effect/Result";
   *
   * const compiled = GlobPattern.compileResult("src/*.ts");
   * Result.isSuccess(compiled) && compiled.success.matches("src/index.ts") // => true
   * ```
   *
   * @category constructors
   */
  static readonly compileResult: {
    /**
     * Data-first: the glob, then the options.
     *
     * **Example** (Compile a glob into a Result)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern"
     *
     * Result.isSuccess(GlobPattern.compileResult("src/*.ts", GlobPatternOptions.make({}))) // => true
     * ```
     */
    (source: string, options?: GlobPatternOptions): Result.Result<GlobPattern, GlobPatternError>
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Compile a glob into a Result in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern"
     *
     * Result.isSuccess(pipe("src/*.ts", GlobPattern.compileResult(GlobPatternOptions.make({})))) // => true
     * ```
     */
    (options?: GlobPatternOptions): (source: string) => Result.Result<GlobPattern, GlobPatternError>
  } = dual(
    (args) => P.isString(args[0]),
    (source: string, options?: GlobPatternOptions): Result.Result<GlobPattern, GlobPatternError> => {
      const engineOptions = toEngineOptions(options)
      return Result.try({
        try: () => {
          compileUnderDefaultsFirstForTheValueInvariant(source)
          const engine = new Minimatch(source, engineOptions)
          const pattern = GlobPattern.make({ source })
          MutableRef.set(pattern.#engine, O.some(engine))
          MutableRef.set(pattern.#engineOptions, engineOptions)
          return pattern
        },
        catch: (e) => {
          if (isGuardExceeded(e)) {
            return GlobPatternError.make({ pattern: source, reason: e.reason, limit: e.limit, actual: e.actual })
          }
          return rethrowForeign(e)
        }
      })
    }
  )

  /**
   * Compile a pattern under the given options — the package's fallible
   * boundary, and the form Effect call sites should reach for. Guard trips
   * (over-length, expansion budget, nesting depth) fail typed with
   * {@link GlobPatternError}; invalid options never reach here (they throw at
   * `GlobPatternOptions.make`, a wiring defect).
   *
   * **Details**
   *
   * Defined in terms of {@link GlobPattern.compileResult} — synchronous
   * callers can use that variant directly. Same semantics, same errors; this
   * form adds only the `GlobPattern.compile` tracing span.
   *
   * **Example** (Compile a pattern in an Effect)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   * import * as Effect from "effect/Effect";
   *
   * const pattern = Effect.runSync(GlobPattern.compile("src/*.ts"));
   * pattern.matches("src/index.ts") // => true
   * ```
   *
   * @category constructors
   */
  static readonly compile: {
    /**
     * Data-first: the glob, then the options.
     *
     * **Example** (Compile a glob in an Effect)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern"
     *
     * Effect.runSync(GlobPattern.compile("src/*.ts", GlobPatternOptions.make({}))).source // => "src/*.ts"
     * ```
     */
    (source: string, options?: GlobPatternOptions): Effect.Effect<GlobPattern, GlobPatternError>
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Compile a glob in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern"
     *
     * Effect.runSync(pipe("src/*.ts", GlobPattern.compile(GlobPatternOptions.make({})))).source // => "src/*.ts"
     * ```
     */
    (options?: GlobPatternOptions): (source: string) => Effect.Effect<GlobPattern, GlobPatternError>
  } = dual(
    (args) => P.isString(args[0]),
    (source: string, options?: GlobPatternOptions): Effect.Effect<GlobPattern, GlobPatternError> =>
      Effect.suspend(() => Effect.fromResult(GlobPattern.compileResult(source, options))).pipe(
        Effect.withSpan("GlobPattern.compile")
      )
  )

  /**
   * Whether `candidate` matches this pattern. Total: never throws, never
   * hangs. The globstar backtracking cap is a documented false negative
   * (upstream's deliberate correctness-for-security trade), never an error.
   *
   * **Example** (Match candidates across path segments)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   *
   * const pattern = GlobPattern.make({ source: "src/**" });
   * pattern.matches("src/lib/index.ts") // => true
   * pattern.matches("test/index.ts") // => false
   * ```
   *
   * @category predicates
   */
  matches(candidate: string): boolean {
    return this.#engineOf().match(candidate)
  }

  /**
   * Whether some path below `directory` could still match: the directory's
   * segments do not contradict any alternative of the pattern.
   *
   * **Details**
   *
   * This is minimatch's partial match, so a directory walker can prune a
   * subtree the pattern can never reach. It honors the compiled options: under
   * the default `dot: false` a dot-directory is not admitted by a wildcard or a
   * globstar. A negated pattern can match outside its inner pattern, and a
   * `matchBase` pattern matches by basename at any depth, so both admit every
   * directory.
   *
   * **Example** (Prune directories a pattern cannot reach)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   *
   * const pattern = GlobPattern.make({ source: "packages/glob/test/**" });
   * pattern.mayMatchBelow("packages/glob") // => true
   * pattern.mayMatchBelow("packages/walker") // => false
   * ```
   *
   * @category predicates
   */
  mayMatchBelow(directory: string): boolean {
    const engine = this.#engineOf()
    if (engine.negate || engine.options.matchBase === true) return true
    return Minimatch.matchWith(engine, directory, { partial: true })
  }

  /**
   * Whether the pattern contains any magic (wildcards, classes, extglobs).
   *
   * **Example** (Distinguish wildcards from literals)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   *
   * GlobPattern.make({ source: "src/*.ts" }).hasMagic // => true
   * GlobPattern.make({ source: "src/index.ts" }).hasMagic // => false
   * ```
   *
   * @category getters
   */
  get hasMagic(): boolean {
    return this.#engineOf().hasMagic()
  }

  /**
   * Whether the pattern is a leading-bang whole-pattern negation.
   *
   * **Example** (Detect whole-pattern negation)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   *
   * GlobPattern.make({ source: "!src/**" }).negated // => true
   * GlobPattern.make({ source: "src/**" }).negated // => false
   * ```
   *
   * @category getters
   */
  get negated(): boolean {
    return this.#engineOf().negate
  }

  /**
   * The single literal path the pattern names, or None when it can match more
   * than one path.
   *
   * **Details**
   *
   * Some only when the pattern is not negated, not `matchBase`, expands to one
   * brace alternative, and every segment of that alternative is literal. The
   * path is the compiled alternative, not the source text: escapes are
   * resolved, so `GlobPattern.escape("a*b.ts")` names `a*b.ts`. A brace
   * pattern such as `{a,b}.ts` is not literal even though `hasMagic` is
   * false, because it names two paths.
   *
   * **Example** (Find the one path a literal pattern names)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   * import * as O from "effect/Option";
   *
   * O.getOrNull(GlobPattern.make({ source: "src/index.ts" }).literalPath) // => "src/index.ts"
   * O.isNone(GlobPattern.make({ source: "src/{a,b}.ts" }).literalPath) // => true
   * ```
   *
   * @category getters
   */
  get literalPath(): O.Option<string> {
    const engine = this.#engineOf()
    if (engine.negate || engine.options.matchBase === true || engine.set.length !== 1) return O.none()
    return pipe(
      A.head(engine.set),
      O.filter((row): row is Array<string> => A.every(row, P.isString)),
      O.map(A.join("/"))
    )
  }

  /**
   * The longest literal directory prefix: the common run of leading literal
   * segments across every brace alternative, joined and slash-terminated;
   * `""` when the first segment carries magic. Designed for directory
   * enumerators; well-defined for default-options patterns.
   *
   * **Gotchas**
   *
   * Meaningful for **non-negated** patterns only. For a negated pattern
   * ({@link GlobPattern.negated}), the prefix is still computed from the inner
   * pattern, but {@link GlobPattern.matches} inverts the result — so the
   * pattern can match paths *outside* this prefix. A consumer that bounds
   * traversal to `enumerationPrefix` (e.g. a walker's descent) will
   * under-enumerate against a negated pattern; guard on `negated` and do not
   * use `enumerationPrefix` as the traversal root there — enumerate from `cwd`
   * or another encompassing root instead. The inversion is not the getter's
   * semantics to express — check `negated` at the call site.
   *
   * **Example** (Find the shared directory prefix)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   *
   * const pattern = GlobPattern.make({ source: "src/{api,lib}/*.ts" });
   * pattern.enumerationPrefix // => "src/"
   * ```
   *
   * @category getters
   */
  get enumerationPrefix(): string {
    const set = this.#engineOf().set
    const common = A.reduce(set, O.none<Array<string>>(), (acc, row) => {
      const literals = plainStringSegmentsBeforeFirstMagicPart(row)
      return acc.pipe(
        O.match({ onNone: () => literals, onSome: (run) => longestCommonLeadingRun(run, literals) }),
        O.some
      )
    })
    return O.match(common, {
      onNone: () => "",
      onSome: (run) => (A.isReadonlyArrayEmpty(run) ? "" : `${A.join(run, "/")}/`)
    })
  }

  /**
   * Whether the pattern can match more than one level below
   * {@link GlobPattern.enumerationPrefix}: true iff any alternative contains
   * a globstar, or a magic segment followed by more segments. It reads each
   * alternative on its own, so brace alternatives with different literal
   * leaders (`{src,dist}/*.ts`) answer false; a walker deciding which
   * directories to enter uses {@link GlobPattern.mayMatchBelow} instead.
   *
   * **Gotchas**
   *
   * Like {@link GlobPattern.enumerationPrefix}, this reads the inner pattern
   * and does not account for whole-pattern negation; guard on
   * {@link GlobPattern.negated} at the call site.
   *
   * **Example** (Choose recursive or single-level traversal)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   *
   * GlobPattern.make({ source: "src/**" }).crossesSegments // => true
   * GlobPattern.make({ source: "src/*.ts" }).crossesSegments // => false
   * ```
   *
   * @category getters
   */
  get crossesSegments(): boolean {
    return A.some(this.#engineOf().set, (row) => {
      if (A.contains(row, GLOBSTAR)) return true
      return O.exists(A.findFirstIndex(row, P.not(P.isString)), (firstMagic) => firstMagic < row.length - 1)
    })
  }

  /**
   * Escape every magic character in `literal` so it matches only itself.
   *
   * **Example** (Match a literal wildcard character)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   *
   * const source = GlobPattern.escape("file*.ts");
   * const pattern = GlobPattern.make({ source });
   * pattern.matches("file*.ts") // => true
   * pattern.matches("file1.ts") // => false
   * ```
   *
   * @category encoding
   */
  static readonly escape: {
    /**
     * Data-first: the literal text, then the options.
     *
     * **Example** (Escape a wildcard)
     *
     * ```ts
     * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern"
     *
     * GlobPattern.escape("*.ts", GlobPatternOptions.make({})) // => "\\*.ts"
     * ```
     */
    (literal: string, options?: GlobPatternOptions): string
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Escape a wildcard in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern"
     *
     * pipe("*.ts", GlobPattern.escape(GlobPatternOptions.make({}))) // => "\\*.ts"
     * ```
     */
    (options?: GlobPatternOptions): (literal: string) => string
  } = dual(
    (args) => P.isString(args[0]),
    (literal: string, options?: GlobPatternOptions): string => engineEscape(literal, toEngineOptions(options))
  )

  /**
   * Undo {@link GlobPattern.escape}.
   *
   * **Example** (Recover an escaped literal)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   *
   * const escaped = GlobPattern.escape("file*.ts");
   * GlobPattern.unescape(escaped) // => "file*.ts"
   * ```
   *
   * @category decoding
   */
  static readonly unescape: {
    /**
     * Data-first: the escaped glob, then the options.
     *
     * **Example** (Unescape a wildcard)
     *
     * ```ts
     * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern"
     *
     * GlobPattern.unescape("\\*.ts", GlobPatternOptions.make({})) // => "*.ts"
     * ```
     */
    (pattern: string, options?: GlobPatternOptions): string
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Unescape a wildcard in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { GlobPattern, GlobPatternOptions } from "@beep/glob/GlobPattern"
     *
     * pipe("\\*.ts", GlobPattern.unescape(GlobPatternOptions.make({}))) // => "*.ts"
     * ```
     */
    (options?: GlobPatternOptions): (pattern: string) => string
  } = dual(
    (args) => P.isString(args[0]),
    (pattern: string, options?: GlobPatternOptions): string => engineUnescape(pattern, toEngineOptions(options))
  )

  /**
   * `Schema.Codec<GlobPattern, string>` — decode a bare pattern string into
   * a compiled default-options GlobPattern; encode back to its source. The
   * house FromString-static idiom for embedding patterns in config schemas;
   * decode failures surface as `SchemaError` for the embedding boundary to
   * normalize.
   *
   * **Example** (Decode and encode a config pattern)
   *
   * ```ts
   * import { GlobPattern } from "@beep/glob/GlobPattern";
   * import * as Effect from "effect/Effect";
   *
   * const pattern = Effect.runSync(GlobPattern.FromString.decodeEffect("src/*.ts"));
   * pattern.matches("src/index.ts") // => true
   * Effect.runSync(GlobPattern.FromString.encodeEffect(pattern)) // => "src/*.ts"
   * ```
   *
   * @category codecs
   */
  static readonly FromString: S.Codec<GlobPattern, string> & {
    readonly decodeEffect: (input: string) => Effect.Effect<GlobPattern, S.SchemaError>
    readonly encodeEffect: (input: GlobPattern) => Effect.Effect<string, S.SchemaError>
  } = S.String.pipe(
    S.decodeTo(
      GlobPattern,
      SchemaTransformation.transform({
        decode: (input: string) => ({ source: input }),
        encode: (encoded: { readonly source: string }) => encoded.source
      })
    ),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace GlobPattern {
  /**
   * `GlobPattern` as it is encoded.
   *
   * @see {@link GlobPattern} for the schema that checks the `source` field
   * @category models
   */
  export interface Encoded {
    readonly source: string
  }
}
