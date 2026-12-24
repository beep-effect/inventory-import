/**
 * The GlobSet facade: multi-pattern include/exclude sets with glob-core's set
 * semantics, where a leading bang marks an exclusion filter applied after
 * positive matching.
 *
 * **Details**
 *
 * This is deliberately distinct from minimatch's whole-pattern negation: both
 * exist, at different levels, on purpose.
 *
 * GlobSet pins default options internally and takes no options surface of its
 * own, so a set means the same thing everywhere. Braced patterns classify per
 * expanded alternative, so `{fonts/main,images/*}` contributes a literal and
 * a wildcard.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { GlobPattern, GlobPatternError } from "./GlobPattern.schema.ts"
import { $I } from "./internal/identity.ts"
import type { GuardExceeded } from "./internal/limits.ts"
import { isGuardExceeded, rethrowForeign } from "./internal/limits.ts"
import { Minimatch, braceExpand } from "./internal/minimatch.ts"

const stripExactlyOneSetExclusionBang = (pattern: string): O.Option<string> =>
  Str.startsWith("!")(pattern) ? O.some(Str.slice(1)(pattern)) : O.none()

const withoutExclusionBang = (pattern: string): string =>
  Str.startsWith("!")(pattern) ? Str.slice(1)(pattern) : pattern

const firstGuardTrip: {
  <E>(patterns: ReadonlyArray<string>, onGuard: (pattern: string, guard: GuardExceeded) => E): O.Option<E>
  <E>(onGuard: (pattern: string, guard: GuardExceeded) => E): (patterns: ReadonlyArray<string>) => O.Option<E>
} = dual(
  2,
  <E>(patterns: ReadonlyArray<string>, onGuard: (pattern: string, guard: GuardExceeded) => E): O.Option<E> => {
    for (const pattern of patterns) {
      const target = withoutExclusionBang(pattern)
      const compiled = Result.try({
        try: () => new Minimatch(target, {}),
        catch: (e) => {
          if (isGuardExceeded(e)) return onGuard(pattern, e)
          return rethrowForeign(e)
        }
      })
      if (Result.isFailure(compiled)) return O.some(compiled.failure)
    }
    return O.none()
  }
)

const allCompileUnderDefaultsElseGuardMessageAsValidationMessage = (patterns: ReadonlyArray<string>): true | string => {
  const trip = firstGuardTrip(
    patterns,
    (pattern, guard) =>
      `pattern ${Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(Str.slice(0, 64)(pattern)), identity)}: ${guard.message}`
  )
  return O.isSome(trip) ? trip.value : true
}

interface Classified {
  readonly excludes: ReadonlyArray<GlobPattern>
  readonly literalSet: MutableHashSet.MutableHashSet<string>
  readonly literals: ReadonlyArray<string>
  readonly wildcards: ReadonlyArray<GlobPattern>
}

interface ClassifiedBuilder {
  readonly exclude: (pattern: GlobPattern) => void
  readonly literalSet: MutableHashSet.MutableHashSet<string>
  readonly literal: (key: string) => void
  readonly wildcard: (pattern: GlobPattern) => void
}

const exactKeyFromEnginesUnescapedSingleRow = (engine: Minimatch): O.Option<string> => {
  if (engine.negate || engine.set.length !== 1) return O.none()
  return A.head(engine.set).pipe(
    O.filter((row): row is Array<string> => A.every(row, P.isString)),
    O.map(A.join("/"))
  )
}

const addLiteral: {
  (builder: ClassifiedBuilder, key: string): void
  (key: string): (builder: ClassifiedBuilder) => void
} = dual(2, (builder: ClassifiedBuilder, key: string): void => {
  if (MutableHashSet.has(builder.literalSet, key)) return
  MutableHashSet.add(builder.literalSet, key)
  builder.literal(key)
})

const routeExpandedIncludeAlternativeByItsOwnMagic: {
  (builder: ClassifiedBuilder, alternative: string): void
  (alternative: string): (builder: ClassifiedBuilder) => void
} = dual(2, (builder: ClassifiedBuilder, alternative: string): void => {
  const engine = new Minimatch(alternative, {})
  const magic = engine.hasMagic()
  if (!magic && engine.comment) return
  const key = magic ? O.none<string>() : exactKeyFromEnginesUnescapedSingleRow(engine)
  O.match(key, {
    onNone: () => {
      builder.wildcard(GlobPattern.make({ source: alternative }))
    },
    onSome: (literal) => addLiteral(builder, literal)
  })
})

const classifyPattern: {
  (builder: ClassifiedBuilder, pattern: string): void
  (pattern: string): (builder: ClassifiedBuilder) => void
} = dual(2, (builder: ClassifiedBuilder, pattern: string): void => {
  O.match(stripExactlyOneSetExclusionBang(pattern), {
    onNone: () => {
      for (const alternative of braceExpand(pattern, {}))
        routeExpandedIncludeAlternativeByItsOwnMagic(builder, alternative)
    },
    onSome: (target) => {
      builder.exclude(GlobPattern.make({ source: target }))
    }
  })
})

/**
 * A compiled multi-pattern include/exclude set: `matches(candidate)` is true when some include accepts it and no exclude does. One encoded field, `patterns` — the source text of every member, preserved verbatim; the classified indexes live in a private field the schema never encodes.
 *
 * **Details**
 *
 * One encoded field, `patterns` — the source text of every member, preserved
 * verbatim; the classified indexes live in a private field the schema never
 * encodes.
 *
 * A member starting with `!` is an exclusion, applied after positive matching.
 * This is set-level exclusion, distinct from a single {@link GlobPattern}'s
 * whole-pattern negation.
 *
 * The structural accessors ({@link GlobSet.literals},
 * {@link GlobSet.wildcards}, {@link GlobSet.excludes}) serve directory
 * enumerators: literals fast-path an exact lookup, wildcards drive directory
 * reads from their `enumerationPrefix`, and `crossesSegments` triggers a
 * bounded recursive descent.
 *
 * **Example** (Match packages while excluding a legacy package)
 *
 * ```ts
 * import { GlobSet } from "@beep/glob/GlobSet";
 * import * as Result from "effect/Result";
 *
 * const compiled = GlobSet.compileResult(["packages/*", "!packages/legacy"]);
 * Result.isSuccess(compiled) && compiled.success.matches("packages/app") // => true
 * Result.isSuccess(compiled) && compiled.success.matches("packages/legacy") // => false
 * ```
 *
 * @see {@link GlobSet.Encoded} for the `patterns` field
 * @category models
 */
export class GlobSet extends S.Class<GlobSet, { readonly brand: unique symbol }>($I.id("GlobSet"))(
  S.Struct({
    patterns: S.Array(S.String).pipe(
      S.annotateKey({
        description: "The ordered include and exclusion pattern sources, preserved verbatim."
      })
    )
  }).check(
    S.makeFilter((v) => allCompileUnderDefaultsElseGuardMessageAsValidationMessage(v.patterns), {
      message: "compilable glob pattern set",
      description:
        "Requires every member, after stripping exactly one set-level exclusion bang, to compile within the default caps; any further leading bang negates the excluded pattern itself."
    })
  ),
  {
    description:
      "A compiled multi-pattern include/exclude set: `matches(candidate)` is true when some include accepts it and no exclude does. One encoded field, `patterns` — the source text of every member, preserved verbatim; the classified indexes live in a private field the schema never encodes."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Caches the classified include and exclusion indexes after their first use.
   *
   * **Example** (Observe stable classification through repeated access)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   *
   * const set = GlobSet.make({ patterns: ["tools/cli", "packages/*"] });
   * set.literals === set.literals // => true
   * ```
   */
  readonly #classified: MutableRef.MutableRef<O.Option<Classified>> = MutableRef.make(O.none())

  /**
   * Lazily classifies expanded include alternatives and exclusion patterns into cached indexes.
   *
   * **Example** (Observe literal and wildcard classification)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   *
   * const set = GlobSet.make({ patterns: ["{tools/cli,packages/*}"] });
   * set.literals[0] // => "tools/cli"
   * set.wildcards.length // => 1
   * ```
   */
  #classify(): Classified {
    const cached = MutableRef.get(this.#classified)
    if (O.isSome(cached)) return cached.value
    const literals: Array<string> = []
    const wildcards: Array<GlobPattern> = []
    const excludes: Array<GlobPattern> = []
    const literalSet = MutableHashSet.empty<string>()
    const builder: ClassifiedBuilder = {
      literal: (key) => {
        literals.push(key)
      },
      literalSet,
      wildcard: (pattern) => {
        wildcards.push(pattern)
      },
      exclude: (pattern) => {
        excludes.push(pattern)
      }
    }
    for (const pattern of this.patterns) classifyPattern(builder, pattern)
    const classified: Classified = { literals, literalSet, wildcards, excludes }
    MutableRef.set(this.#classified, O.some(classified))
    return classified
  }

  /**
   * Retrieves the cached literal hash set used for exact-match lookups.
   *
   * **Example** (Match a literal through the cached lookup)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   *
   * const set = GlobSet.make({ patterns: ["tools/cli"] });
   * set.matches("tools/cli") // => true
   * ```
   */
  #literals(): MutableHashSet.MutableHashSet<string> {
    return this.#classify().literalSet
  }

  /**
   * Compile a pattern set, synchronously — the primitive form, mirroring
   * {@link GlobPattern.compileResult}. Set compilation is pure
   * string→predicate work with no IO and no async step, so the sync form is
   * the real primitive and {@link GlobSet.compile} is derived from it.
   *
   * **Details**
   *
   * Total: never throws for pattern input. Fails on the FIRST uncompilable
   * member, coming back as a `Result` failure whose {@link GlobPatternError}
   * names the offending source pattern in `pattern` (bang included for
   * exclusions).
   *
   * For synchronous call sites that cannot host an Effect — a lint-staged
   * handler, a config predicate — this removes the
   * `Effect.runSync(Effect.result(...))` escape hatch: pair it with
   * `Result.isSuccess` and read `.success` directly. Effect call sites should
   * prefer {@link GlobSet.compile}, which carries the tracing span.
   *
   * **Example** (Compile a set without running an Effect)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   * import * as Result from "effect/Result";
   *
   * const compiled = GlobSet.compileResult(["packages/*", "!packages/legacy"]);
   * Result.isSuccess(compiled) // => true
   * ```
   *
   * @category constructors
   */
  static compileResult(patterns: ReadonlyArray<string>): Result.Result<GlobSet, GlobPatternError> {
    return O.match(
      firstGuardTrip(patterns, (pattern, guard) =>
        GlobPatternError.make({ pattern, reason: guard.reason, limit: guard.limit, actual: guard.actual })
      ),
      {
        onNone: () => Result.succeed(GlobSet.make({ patterns })),
        onSome: Result.fail
      }
    )
  }

  /**
   * Compile a pattern set — with {@link GlobPattern.compile}, the package's
   * only other fallible boundary, and the form Effect call sites should reach
   * for. Fails typed on the FIRST uncompilable member, with the error's
   * `pattern` field naming the offending source pattern (bang included for
   * exclusions).
   *
   * **Details**
   *
   * Defined in terms of {@link GlobSet.compileResult} — synchronous callers
   * can use that variant directly. Same semantics, same errors; this form
   * adds only the `GlobSet.compile` tracing span.
   *
   * **Example** (Compile and match a set in an Effect)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   * import * as Effect from "effect/Effect";
   *
   * const set = Effect.runSync(GlobSet.compile(["packages/*"]));
   * set.matches("packages/app") // => true
   * ```
   *
   * @category constructors
   */
  static readonly compile = Effect.fn("GlobSet.compile")(function* (
    patterns: ReadonlyArray<string>
  ): Effect.fn.Return<GlobSet, GlobPatternError> {
    return yield* Effect.fromResult(GlobSet.compileResult(patterns))
  })

  /**
   * Whether `candidate` matches the set: some include accepts it (literal
   * exact-match fast path, then wildcards) and no exclude does. Total.
   *
   * **Example** (Apply include and exclusion filters)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   *
   * const set = GlobSet.make({ patterns: ["packages/*", "!packages/legacy"] });
   * set.matches("packages/app") // => true
   * set.matches("packages/legacy") // => false
   * ```
   *
   * @category predicates
   */
  matches(candidate: string): boolean {
    const { wildcards, excludes } = this.#classify()
    const included = MutableHashSet.has(this.#literals(), candidate) || A.some(wildcards, (w) => w.matches(candidate))
    if (!included) return false
    return !A.some(excludes, (e) => e.matches(candidate))
  }

  /**
   * Whether `candidate` is caught by the exclusion filter, independently of inclusion.
   *
   * **Example** (Check exclusion independently of inclusion)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   *
   * const set = GlobSet.make({ patterns: ["!packages/legacy"] });
   * set.isExcluded("packages/legacy") // => true
   * ```
   *
   * @category predicates
   */
  isExcluded(candidate: string): boolean {
    return A.some(this.#classify().excludes, (e) => e.matches(candidate))
  }

  /**
   * The deduped effective literal include paths (unescaped), in first-seen order.
   *
   * **Example** (Inspect deduplicated literal includes)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   *
   * const set = GlobSet.make({ patterns: ["tools/cli", "tools/cli", "packages/*"] });
   * set.literals.length // => 1
   * set.literals[0] // => "tools/cli"
   * ```
   *
   * @category getters
   */
  get literals(): ReadonlyArray<string> {
    return this.#classify().literals
  }

  /**
   * The include alternatives the engine must match, compiled: every magic
   * alternative, plus the rare non-magic shapes an exact-string key cannot
   * represent (whole-pattern negation from a brace alternative).
   *
   * **Example** (Inspect compiled wildcard alternatives)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   *
   * const set = GlobSet.make({ patterns: ["{tools/cli,packages/*}"] });
   * set.wildcards.length // => 1
   * set.wildcards[0]?.matches("packages/app") // => true
   * ```
   *
   * @category getters
   */
  get wildcards(): ReadonlyArray<GlobPattern> {
    return this.#classify().wildcards
  }

  /**
   * The exclusion patterns (leading bang stripped), compiled.
   *
   * **Example** (Inspect exclusion patterns without the set marker)
   *
   * ```ts
   * import { GlobSet } from "@beep/glob/GlobSet";
   *
   * const set = GlobSet.make({ patterns: ["packages/*", "!packages/legacy"] });
   * set.excludes.length // => 1
   * set.excludes[0]?.source // => "packages/legacy"
   * ```
   *
   * @category getters
   */
  get excludes(): ReadonlyArray<GlobPattern> {
    return this.#classify().excludes
  }
}

export declare namespace GlobSet {
  /**
   * `GlobSet` as it is encoded.
   *
   * @see {@link GlobSet} for the schema that checks the `patterns` field
   * @category models
   */
  export interface Encoded {
    readonly patterns: readonly string[]
  }
}
