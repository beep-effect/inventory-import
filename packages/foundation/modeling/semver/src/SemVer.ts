/**
 * Strict SemVer 2.0.0 versions, version bumping and their typed parse and
 * overflow errors.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as F from "effect/Function"
import * as Hash from "effect/Hash"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { defect } from "@beep/utils/Defect"

import { formatVersion, parseVersion } from "./internal/grammar.ts"
import { $I } from "./internal/identity.ts"
import { compareBuild, compareParts, versionConstructor } from "./internal/order.ts"

/**
 * Indicates that a string could not be parsed as a valid SemVer 2.0.0 version.
 *
 * **Details**
 *
 * The grammar is the SemVer 2.0.0 specification's, at https://semver.org.
 *
 * Raised by {@link SemVer.parse}. The decode direction of
 * {@link SemVer.FromString} reports the same failure through a generic
 * `Schema` parse error instead of this class, carrying the same message.
 * Unlike node-semver, no loose parsing or `v`-prefix coercion is performed.
 *
 * **Example** (Inspect a strict parsing error)
 *
 * ```ts
 * import { InvalidVersionError } from "@beep/semver/SemVer";
 *
 * const error = InvalidVersionError.make({ input: "v1.2.3", position: 0 });
 * error.message // => "Invalid version string: \"v1.2.3\" at position 0"
 * ```
 *
 * @see {@link InvalidVersionError.Encoded} for fields such as `input` and `_tag`
 * @category errors
 */
export class InvalidVersionError extends S.TaggedError<InvalidVersionError, { readonly brand: unique symbol }>(
  $I.id("InvalidVersionError")
)(
  "InvalidVersionError",
  {
    /** The raw input string that failed to parse. */
    input: S.String.pipe(S.annotateKey({ description: "The raw input string that failed to parse." })),
    /** The character position where parsing failed, if available. */
    position: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description: "The character position where parsing failed, if available."
      })
    )
  },
  {
    description: "Indicates that a string could not be parsed as a valid SemVer 2.0.0 version."
  }
) {
  /**
   * Describes the rejected version string and includes its failure position when available.
   *
   * **Example** (Read a parsing failure message)
   *
   * ```ts
   * import { InvalidVersionError } from "@beep/semver/SemVer";
   *
   * InvalidVersionError.make({ input: "bad" }).message // => "Invalid version string: \"bad\""
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const base = `Invalid version string: "${this.input}"`
    return O.match(O.fromUndefinedOr(this.position), {
      onNone: () => base,
      onSome: (position) => `${base} at position ${position}`
    })
  }
}
export declare namespace InvalidVersionError {
  /**
   * `InvalidVersionError` as it is encoded.
   *
   * @see {@link InvalidVersionError} for the schema that checks fields such as `input` and `_tag`
   * @category models
   */
  export interface Encoded {
    readonly input: string
    readonly _tag: "InvalidVersionError"
    readonly position?: number
  }
}

const nonNegativeInteger = S.Finite.check(
  S.makeFilterGroup([
    S.isInt({
      description: "A safe integer version component or numeric prerelease identifier."
    }),
    S.isBetween(
      { minimum: 0, maximum: Number.MAX_SAFE_INTEGER },
      {
        description: "A version number between zero and the maximum safe integer, inclusive."
      }
    )
  ])
).pipe(
  $I.annotate("NonNegativeInteger", {
    description: "A finite, non-negative safe integer used for version components and numeric prerelease identifiers."
  })
)

// No lookahead: a JSON Schema pattern and any other regex engine read these patterns the same way.
const versionCore = String.raw`(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)`
const prereleasePart = "(0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)"
const prereleaseSuffix = String.raw`(-${prereleasePart}(\.${prereleasePart})*)?`
const buildSuffix = String.raw`(\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?`
const coreVersionPattern = new RegExp(`^${versionCore}$`, "u")
const pinnableVersionPattern = new RegExp(`^${versionCore}${prereleaseSuffix}$`, "u")
const exactVersionPattern = new RegExp(`^${versionCore}${prereleaseSuffix}${buildSuffix}$`, "u")
/** Text that starts or ends with whitespace, which a strict version refuses. */
const outerSpacePattern = /^\s|\s$/u
const hasOuterSpace = (input: string): boolean => outerSpacePattern.test(input)

// No lookahead: a JSON Schema pattern and any other regex engine read these patterns the same way.
const prereleaseIdentifier = S.Union([
  S.String.check(
    S.isPattern(/^[0-9]*[A-Za-z-][0-9A-Za-z-]*$/u, {
      description: "An ASCII alphanumeric or hyphen prerelease identifier containing at least one non-digit."
    })
  ),
  nonNegativeInteger
]).pipe(
  $I.annotate("PrereleaseIdentifier", {
    description:
      "A canonical prerelease identifier: a non-negative safe integer or an ASCII alphanumeric or hyphen string containing a non-digit."
  })
)

const buildIdentifier = S.String.check(
  S.makeFilterGroup([
    S.isPattern(/^[0-9A-Za-z-]+$/u, {
      description: "A non-empty ASCII alphanumeric or hyphen build metadata identifier."
    })
  ])
).pipe(
  $I.annotate("BuildIdentifier", {
    description: "A build metadata identifier that allows leading zeros and all-digit strings."
  })
)

const ExactVersionString = S.String.pipe(
  S.check(
    S.makeFilterGroup([
      S.makeFilter(
        (value) =>
          SemVer.isValid(value)
            ? undefined
            : "Expected an exact SemVer 2.0.0 version string (ranges, partial versions, dist-tags and surrounding whitespace are not valid)",
        {
          description: "An exact SemVer 2.0.0 version string without surrounding whitespace."
        }
      )
    ])
  ),
  S.check(
    S.isPattern(exactVersionPattern, {
      description: "The SemVer 2.0.0 version grammar, so generators produce well-formed versions."
    })
  ),
  $I.annotate("ExactVersionString", {
    description: "An exact SemVer 2.0.0 version string without surrounding whitespace."
  }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema)
  }))
)

const PinnableVersionString = S.String.pipe(
  S.check(
    S.makeFilterGroup([
      S.makeFilter(
        (value) =>
          SemVer.isPinnable(value)
            ? undefined
            : "Expected an exact SemVer version with no build metadata (ranges, partial versions, dist-tags and surrounding whitespace are not pinnable)",
        {
          description: "An exact SemVer version string without build metadata or surrounding whitespace."
        }
      )
    ])
  ),
  S.check(
    S.isPattern(pinnableVersionPattern, {
      description: "The SemVer 2.0.0 version grammar without build metadata, so generators produce pins."
    })
  ),
  $I.annotate("PinnableVersionString", {
    description: "An exact SemVer version string without build metadata or surrounding whitespace."
  }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema)
  }))
)

const extremeBy: {
  (beats: (v: SemVer, held: SemVer) => boolean): (versions: ReadonlyArray<SemVer>) => O.Option<SemVer>
  (versions: ReadonlyArray<SemVer>, beats: (v: SemVer, held: SemVer) => boolean): O.Option<SemVer>
} = F.dual(2, (versions: ReadonlyArray<SemVer>, beats: (v: SemVer, held: SemVer) => boolean): O.Option<SemVer> =>
  A.reduce(versions, O.none<SemVer>(), (best, v) =>
    O.match(best, {
      onNone: () => O.some(v),
      onSome: (held) => (beats(v, held) ? O.some(v) : best)
    })
  )
)

const latestBy: {
  <K>(keyOf: (version: SemVer) => K): (versions: ReadonlyArray<SemVer>) => ReadonlyArray<SemVer>
  <K>(versions: ReadonlyArray<SemVer>, keyOf: (version: SemVer) => K): ReadonlyArray<SemVer>
} = F.dual(2, <K>(versions: ReadonlyArray<SemVer>, keyOf: (version: SemVer) => K): ReadonlyArray<SemVer> => {
  const latest = MutableHashMap.empty<K, SemVer>()
  for (const version of F.pipe(versions, SemVer.sort)) {
    MutableHashMap.set(latest, keyOf(version), version)
  }
  return latest.pipe(MutableHashMap.values, A.fromIterable)
})

/**
 * A parsed SemVer 2.0.0 version: an Effect `Schema.Class` whose fields are validated in-schema (non-negative integer components, well-formed identifiers), so `SemVer.make` only produces valid versions.
 *
 * **Details**
 *
 * The grammar is the SemVer 2.0.0 specification's, at https://semver.org.
 *
 * Instance methods are the canonical API; cross-cutting operations exist as
 * dual statics on the class. The string representation is the schema's
 * encoded form via {@link SemVer.FromString}.
 *
 * **Example** (Bump a minor version and compare stability)
 *
 * ```ts
 * import { SemVer } from "@beep/semver/SemVer";
 * import * as Effect from "effect/Effect";
 *
 * const program = Effect.gen(function* () {
 *   const v = yield* SemVer.parse("1.2.3");
 *   const next = v.bump.minor();
 *   return `${next.toString()}, ${v.gt(next)}, ${next.isStable}`;
 * });
 *
 * Effect.runSync(program) // => "1.3.0, false, true"
 * ```
 *
 * @see {@link SemVer.Encoded} for fields such as `major` and `minor`
 * @category models
 */
export class SemVer extends S.Class<SemVer, { readonly brand: unique symbol }>($I.id("SemVer"))(
  {
    /** The major version component; incompatible API changes. */
    major: nonNegativeInteger.pipe(
      S.annotateKey({ description: "The major version component; incompatible API changes." })
    ),
    /** The minor version component; backward-compatible functionality. */
    minor: nonNegativeInteger.pipe(
      S.annotateKey({ description: "The minor version component; backward-compatible functionality." })
    ),
    /** The patch version component; backward-compatible fixes. */
    patch: nonNegativeInteger.pipe(
      S.annotateKey({ description: "The patch version component; backward-compatible fixes." })
    ),
    /** Prerelease identifiers, most-significant first; `[]` for a stable version. */
    prerelease: S.Array(prereleaseIdentifier).pipe(
      S.annotateKey({
        description: "Prerelease identifiers, most-significant first; `[]` for a stable version."
      })
    ),
    /** Build metadata identifiers; ignored by precedence comparisons (§10). */
    build: S.Array(buildIdentifier).pipe(
      S.annotateKey({
        description: "Build metadata identifiers; ignored by precedence comparisons (§10)."
      })
    )
  },
  {
    description:
      "A parsed SemVer 2.0.0 version: an Effect `Schema.Class` whose fields are validated in-schema (non-negative integer components, well-formed identifiers), so `SemVer.make` only produces valid versions."
  }
) {
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)

  /**
   * Schema transformation between the canonical version string and
   * {@link SemVer}: decoding parses with the strict grammar, encoding
   * prints `major.minor.patch[-prerelease][+build]`.
   *
   * **Example** (Decode and encode a canonical version)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as Effect from "effect/Effect";
   * import * as S from "effect/Schema";
   *
   * const roundTrip = S.decodeEffect(SemVer.FromString)("1.2.3-rc.1+build").pipe(
   *   Effect.flatMap(S.encodeEffect(SemVer.FromString))
   * );
   * Effect.runSync(roundTrip) // => "1.2.3-rc.1+build"
   * ```
   *
   * @category models
   */
  static readonly FromString: S.Codec<SemVer, string> & {
    readonly decodeEffect: (input: string) => Effect.Effect<SemVer, S.SchemaError>
    readonly encodeUnknownEffect: (input: unknown) => Effect.Effect<string, S.SchemaError>
  } = S.String.pipe(
    S.decodeTo(
      SemVer,
      SchemaTransformation.transformEffect<SemVer.Encoded, string>({
        decode: (input: string) => {
          const result = parseVersion(input)
          return result.ok
            ? Effect.succeed(result.value)
            : Effect.fail(
                new SchemaIssue.InvalidValue(
                  { message: `Invalid version string: "${result.input}" at position ${result.position}` },
                  input
                )
              )
        },
        encode: (parts) => Effect.succeed(formatVersion(parts))
      })
    ),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema)
    }))
  )

  /**
   * A bare `MAJOR.MINOR.PATCH` string without leading zeroes, prerelease or build metadata.
   * Keeps the original digits for identity inputs, even beyond the safe integer range.
   *
   * @category models
   */
  static readonly CoreVersionString = S.String.check(
    S.isPattern(coreVersionPattern, { description: "Three dot-separated decimal integers without leading zeroes." })
  ).pipe($I.annotate("CoreVersionString", { description: "The MAJOR.MINOR.PATCH core of a semantic version." }))

  /**
   * `Schema.String` refined by {@link SemVer.isValid}: an exact SemVer 2.0.0
   * version string whose type stays `string`.
   *
   * **Details**
   *
   * For consumer structs whose field must remain a plain string — a manifest
   * model, an action input — while still refusing everything that is not
   * exactly one version: ranges, partial versions, dist-tags, and padded
   * input (see {@link SemVer.isValid} for the whitespace posture). Build
   * metadata is valid grammar and passes; reach for
   * {@link SemVer.PinnableVersionString} when the `+` position is spoken for.
   * Decode to a {@link SemVer} instance with {@link SemVer.FromString}
   * instead when the parsed components are wanted.
   *
   * **Example** (Validate a plain version string)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as S from "effect/Schema";
   *
   * S.is(SemVer.ExactVersionString)("1.2.3+build") // => true
   * S.is(SemVer.ExactVersionString)("^1.2.3") // => false
   * ```
   *
   * @category models
   */
  static readonly ExactVersionString: S.String & {
    readonly decodeUnknownResult: (input: unknown) => Result.Result<string, S.SchemaError>
  } = ExactVersionString

  /**
   * `Schema.String` refined by {@link SemVer.isPinnable}: an exact,
   * build-metadata-free SemVer 2.0.0 version string whose type stays
   * `string`.
   *
   * **Details**
   *
   * The corepack-pinnable notion: what the `<name>@<version>[+<integrity>]`
   * pin grammar can express in its version position, where the first `+`
   * always begins the integrity component. `@effected/package-json`'s
   * `PackageManager` field model uses this schema directly.
   *
   * **Example** (Validate a prerelease pin)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as S from "effect/Schema";
   *
   * S.is(SemVer.PinnableVersionString)("1.2.3-rc.1") // => true
   * S.is(SemVer.PinnableVersionString)("~1.2.3") // => false
   * ```
   *
   * @category models
   */
  static readonly PinnableVersionString: S.String & {
    readonly decodeUnknownResult: (input: unknown) => Result.Result<string, S.SchemaError>
  } = PinnableVersionString

  /**
   * Parse a strict SemVer 2.0.0 version string, synchronously, returning a
   * `Result` instead of an `Effect`.
   *
   * **Details**
   *
   * Rejects `v`/`V` prefixes, `=` prefixes, leading zeros on numeric
   * identifiers and partially consumed input.
   *
   * **Gotchas**
   *
   * **Surrounding whitespace is TRIMMED before parsing**, matching
   * node-semver's constructor: `" 1.2.3"` parses successfully. When padded
   * input should be the caller's error rather than silently canonicalized,
   * reach for {@link SemVer.isValid} / {@link SemVer.ExactVersionString}
   * (or their pinnable twins), which deliberately reject it.
   *
   * {@link SemVer.parse} is defined in terms of this function; the two never
   * diverge. Reach for the `Effect` variant inside Effect code — it carries
   * the `SemVer.parse` tracing span — and for this one at synchronous
   * boundaries.
   *
   * **Example** (Parse a version and reject a prefixed version)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as Result from "effect/Result";
   *
   * const ok = SemVer.parseResult("1.2.3");
   * if (Result.isSuccess(ok)) {
   *   ok.success.major // => 1
   * }
   * const bad = SemVer.parseResult("v1.2.3");
   * if (Result.isFailure(bad)) {
   *   bad.failure._tag // => "InvalidVersionError"
   * }
   * ```
   *
   * @category converting
   */
  static parseResult(input: string): Result.Result<SemVer, InvalidVersionError> {
    const result = parseVersion(input)
    if (!result.ok) {
      return Result.fail(InvalidVersionError.make({ input: result.input, position: result.position }))
    }
    return Result.succeed(SemVer.make(result.value))
  }

  /**
   * Parse a strict SemVer 2.0.0 version string. Defined in terms of
   * {@link SemVer.parseResult} — synchronous callers can use that variant
   * directly.
   *
   * **Example** (Run strict version parsing)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as Effect from "effect/Effect";
   *
   * Effect.runSync(SemVer.parse("1.2.3")).toString() // => "1.2.3"
   * ```
   *
   * @category converting
   */
  static readonly parse = Effect.fn("SemVer.parse")((input: string) => Effect.fromResult(SemVer.parseResult(input)))

  /**
   * Whether `input` is a valid SemVer 2.0.0 version string, exactly as
   * given.
   *
   * **Details**
   *
   * Strict grammar validity — the same grammar as {@link SemVer.parseResult}
   * — with one deliberate divergence: surrounding whitespace is **rejected**.
   * `parseResult` trims its input (matching node-semver, whose `SemVer`
   * constructor trims), so `" 1.2.3"` parses; this predicate answers a
   * different question — "is this string, byte for byte, a version?" — and a
   * padded input is the caller's bug to surface, not this package's to hide.
   * Build metadata is valid grammar (`isValid("1.2.3+build")` is `true`);
   * reach for {@link SemVer.isPinnable} when the `+` position must stay
   * free.
   *
   * **Example** (Reject padded input without coercion)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.isValid("1.2.3+build") // => true
   * SemVer.isValid(" 1.2.3") // => false
   * ```
   *
   * @category predicates
   */
  static isValid(input: string): boolean {
    return !hasOuterSpace(input) && Result.isSuccess(SemVer.parseResult(input))
  }

  /**
   * Whether `input` is a corepack-pinnable version string: valid by
   * {@link SemVer.isValid} **and** carrying no build metadata.
   *
   * **Details**
   *
   * The notion the `<name>@<version>[+<integrity>]` pin grammar needs: there
   * the first `+` after the version always begins the integrity component,
   * so a version carrying build identifiers would encode to a string that
   * re-parses differently. Prerelease versions are pinnable; the whitespace
   * posture is {@link SemVer.isValid}'s.
   *
   * **Example** (Keep the integrity separator available)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.isPinnable("1.2.3-rc.1") // => true
   * SemVer.isPinnable("1.2.3+build") // => false
   * ```
   *
   * @category predicates
   */
  static isPinnable(input: string): boolean {
    if (hasOuterSpace(input)) {
      return false
    }
    const parsed = SemVer.parseResult(input)
    return Result.isSuccess(parsed) && A.isReadonlyArrayEmpty(parsed.success.build)
  }

  /**
   * Positional convenience constructor: `SemVer.of(1, 2, 3)`.
   *
   * **Example** (Construct a version from ordered components)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 2, 3, ["rc", 1], ["build"]).toString() // => "1.2.3-rc.1+build"
   * ```
   *
   * @category constructors
   */
  static readonly of: {
    (
      major: number,
      minor: number,
      patch: number,
      prerelease?: ReadonlyArray<string | number>,
      build?: ReadonlyArray<string>
    ): SemVer
    (
      minor: number,
      patch: number,
      prerelease?: ReadonlyArray<string | number>,
      build?: ReadonlyArray<string>
    ): (major: number) => SemVer
  } = versionConstructor((fields): SemVer => SemVer.make(fields))

  /**
   * `Order` instance following SemVer 2.0.0 precedence (§11); build
   * metadata is ignored (§10).
   *
   * **Example** (Compare precedence without build metadata)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.Order(SemVer.of(1, 2, 3, [], ["a"]), SemVer.of(1, 2, 3, [], ["b"])) // => 0
   * ```
   *
   * @category combinators
   */
  static readonly Order: Order.Order<SemVer> = Order.make((a, b) => a.compare(b))

  /**
   * `Order` instance that additionally compares build metadata lexically
   * when versions are otherwise equal, producing a total order over
   * distinct version strings. Not spec precedence — use {@link SemVer.Order}
   * unless a deterministic tiebreak across build metadata is required.
   *
   * **Example** (Break a precedence tie by build metadata)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.OrderWithBuild(SemVer.of(1, 2, 3, [], ["a"]), SemVer.of(1, 2, 3, [], ["b"])) // => -1
   * ```
   *
   * @category combinators
   */
  static readonly OrderWithBuild: Order.Order<SemVer> = Order.make((a, b) => {
    const base = a.compare(b)
    return base !== 0 ? base : compareBuild(a.build, b.build)
  })

  /**
   * Compare two versions. Returns `-1`, `0`, or `1`. Dual API.
   *
   * @category combinators
   */
  static readonly compare: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Compare two versions, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.compare(SemVer.of(2, 0, 0))(SemVer.of(1, 0, 0)) // => -1
     * ```
     */
    (that: SemVer): (self: SemVer) => -1 | 0 | 1
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Compare two versions)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.compare(SemVer.of(1, 0, 0), SemVer.of(2, 0, 0)) // => -1
     * ```
     */
    (self: SemVer, that: SemVer): -1 | 0 | 1
  } = F.dual(2, (self: SemVer, that: SemVer): -1 | 0 | 1 => self.compare(that))

  /**
   * Test whether `self > that`. Dual API.
   *
   * @category predicates
   */
  static readonly gt: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Test greater precedence, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.gt(SemVer.of(2, 0, 0))(SemVer.of(3, 0, 0)) // => true
     * ```
     */
    (that: SemVer): (self: SemVer) => boolean
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Test greater precedence)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.gt(SemVer.of(3, 0, 0), SemVer.of(2, 0, 0)) // => true
     * ```
     */
    (self: SemVer, that: SemVer): boolean
  } = F.dual(2, (self: SemVer, that: SemVer): boolean => self.gt(that))

  /**
   * Test whether `self >= that`. Dual API.
   *
   * @category predicates
   */
  static readonly gte: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Include equal precedence, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.gte(SemVer.of(1, 0, 0))(SemVer.of(1, 0, 0)) // => true
     * ```
     */
    (that: SemVer): (self: SemVer) => boolean
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Include equal precedence)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.gte(SemVer.of(1, 0, 0), SemVer.of(1, 0, 0)) // => true
     * ```
     */
    (self: SemVer, that: SemVer): boolean
  } = F.dual(2, (self: SemVer, that: SemVer): boolean => self.gte(that))

  /**
   * Test whether `self < that`. Dual API.
   *
   * @category predicates
   */
  static readonly lt: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Test lower precedence, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.lt(SemVer.of(2, 0, 0))(SemVer.of(1, 0, 0)) // => true
     * ```
     */
    (that: SemVer): (self: SemVer) => boolean
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Test lower precedence)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.lt(SemVer.of(1, 0, 0), SemVer.of(2, 0, 0)) // => true
     * ```
     */
    (self: SemVer, that: SemVer): boolean
  } = F.dual(2, (self: SemVer, that: SemVer): boolean => self.lt(that))

  /**
   * Test whether `self <= that`. Dual API.
   *
   * @category predicates
   */
  static readonly lte: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Include equal lower precedence, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.lte(SemVer.of(1, 0, 0))(SemVer.of(1, 0, 0)) // => true
     * ```
     */
    (that: SemVer): (self: SemVer) => boolean
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Include equal lower precedence)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.lte(SemVer.of(1, 0, 0), SemVer.of(1, 0, 0)) // => true
     * ```
     */
    (self: SemVer, that: SemVer): boolean
  } = F.dual(2, (self: SemVer, that: SemVer): boolean => self.lte(that))

  /**
   * Test whether two versions are equal (ignores build metadata). Dual API.
   *
   * @category predicates
   */
  static readonly equal: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Ignore build metadata in equality, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.equal(SemVer.of(1, 0, 0, [], ["b"]))(SemVer.of(1, 0, 0, [], ["a"])) // => true
     * ```
     */
    (that: SemVer): (self: SemVer) => boolean
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Ignore build metadata in equality)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.equal(SemVer.of(1, 0, 0, [], ["a"]), SemVer.of(1, 0, 0, [], ["b"])) // => true
     * ```
     */
    (self: SemVer, that: SemVer): boolean
  } = F.dual(2, (self: SemVer, that: SemVer): boolean => self.equal(that))

  /**
   * Test whether two versions are not equal (ignores build metadata). Dual API.
   *
   * @category predicates
   */
  static readonly neq: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Detect different precedence, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.neq(SemVer.of(2, 0, 0))(SemVer.of(1, 0, 0)) // => true
     * ```
     */
    (that: SemVer): (self: SemVer) => boolean
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Detect different precedence)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * SemVer.neq(SemVer.of(1, 0, 0), SemVer.of(2, 0, 0)) // => true
     * ```
     */
    (self: SemVer, that: SemVer): boolean
  } = F.dual(2, (self: SemVer, that: SemVer): boolean => self.neq(that))

  /**
   * Strip components below the given level: `"prerelease"` keeps only
   * `major.minor.patch`, `"build"` keeps the prerelease but drops build
   * metadata. Dual API.
   *
   * @category combinators
   */
  static readonly truncate: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Drop prerelease and build components, data-last)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * const version = SemVer.of(1, 2, 3, ["rc", 1], ["build"]);
     * SemVer.truncate("prerelease")(version).toString() // => "1.2.3"
     * SemVer.truncate("build")(version).toString() // => "1.2.3-rc.1"
     * ```
     */
    (level: "prerelease" | "build"): (self: SemVer) => SemVer
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Drop prerelease and build components)
     *
     * ```ts
     * import { SemVer } from "@beep/semver/SemVer";
     *
     * const version = SemVer.of(1, 2, 3, ["rc", 1], ["build"]);
     * SemVer.truncate(version, "prerelease").toString() // => "1.2.3"
     * SemVer.truncate("build")(version).toString() // => "1.2.3-rc.1"
     * ```
     */
    (self: SemVer, level: "prerelease" | "build"): SemVer
  } = F.dual(2, (self: SemVer, level: "prerelease" | "build"): SemVer =>
    level === "prerelease"
      ? SemVer.make({ major: self.major, minor: self.minor, patch: self.patch, prerelease: [], build: [] })
      : SemVer.make({
          major: self.major,
          minor: self.minor,
          patch: self.patch,
          prerelease: self.prerelease,
          build: []
        })
  )

  /**
   * Sort versions ascending by SemVer precedence. Returns a new array.
   *
   * **Example** (Collect versions with sort)
   *
   * ```ts
   * import * as A from "effect/Array";
   * import { pipe } from "effect/Function";
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * const versions = [SemVer.of(2, 0, 0), SemVer.of(1, 0, 0), SemVer.of(1, 0, 1)];
   * pipe(versions, SemVer.sort, A.map((version) => version.toString()), A.join(", ")) // => "1.0.0, 1.0.1, 2.0.0"
   * ```
   *
   * @category combinators
   */
  static sort(versions: ReadonlyArray<SemVer>): Array<SemVer> {
    return A.sort(versions, SemVer.Order)
  }

  /**
   * Sort versions descending by SemVer precedence. Returns a new array.
   *
   * **Example** (Collect versions with rsort)
   *
   * ```ts
   * import * as A from "effect/Array";
   * import { pipe } from "effect/Function";
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * const versions = [SemVer.of(2, 0, 0), SemVer.of(1, 0, 0), SemVer.of(1, 0, 1)];
   * pipe(versions, SemVer.rsort, A.map((version) => version.toString()), A.join(", ")) // => "2.0.0, 1.0.1, 1.0.0"
   * ```
   *
   * @category combinators
   */
  static rsort(versions: ReadonlyArray<SemVer>): Array<SemVer> {
    return A.sort(versions, Order.flip(SemVer.Order))
  }

  /**
   * Highest version, or `Option.none()` if the array is empty.
   *
   * **Example** (Find the maximum version and handle an empty collection)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as O from "effect/Option";
   *
   * const versions = [SemVer.of(1, 0, 0), SemVer.of(2, 0, 0)];
   * O.getOrThrow(SemVer.max(versions)).toString() // => "2.0.0"
   * O.isNone(SemVer.max([])) // => true
   * ```
   *
   * @category combinators
   */
  static max(versions: ReadonlyArray<SemVer>): O.Option<SemVer> {
    return extremeBy(versions, (v, held) => v.gt(held))
  }

  /**
   * Lowest version, or `Option.none()` if the array is empty.
   *
   * **Example** (Find the minimum version and handle an empty collection)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as O from "effect/Option";
   *
   * const versions = [SemVer.of(1, 0, 0), SemVer.of(2, 0, 0)];
   * O.getOrThrow(SemVer.min(versions)).toString() // => "1.0.0"
   * O.isNone(SemVer.min([])) // => true
   * ```
   *
   * @category combinators
   */
  static min(versions: ReadonlyArray<SemVer>): O.Option<SemVer> {
    return extremeBy(versions, (v, held) => v.lt(held))
  }

  /**
   * Group versions by major (`"1"`), major.minor (`"1.2"`) or
   * major.minor.patch (`"1.2.3"`) key. Groups and their members are in
   * ascending precedence order. Pure derivation — an immutable record, not
   * a service operation.
   *
   * @category combinators
   */
  static readonly groupBy: {
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Read versions grouped by minor)
     *
     * ```ts
     * import * as A from "effect/Array";
     * import { pipe } from "effect/Function";
     * import { SemVer } from "@beep/semver/SemVer";
     * import * as O from "effect/Option";
     * import * as R from "effect/Record";
     *
     * const groups = SemVer.groupBy([SemVer.of(1, 2, 4), SemVer.of(1, 2, 3)], "minor");
     * const group = O.getOrThrow(R.get(groups, "1.2"));
     * pipe(group, A.map((version) => version.toString()), A.join(", ")) // => "1.2.3, 1.2.4"
     * ```
     */
    (
      versions: ReadonlyArray<SemVer>,
      strategy: "major" | "minor" | "patch"
    ): R.ReadonlyRecord.GroupByResult<string, ReadonlyArray<SemVer>>
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Read versions grouped by minor, data-last)
     *
     * ```ts
     * import * as A from "effect/Array";
     * import { pipe } from "effect/Function";
     * import { SemVer } from "@beep/semver/SemVer";
     * import * as O from "effect/Option";
     * import * as R from "effect/Record";
     *
     * const groups = SemVer.groupBy("minor")([SemVer.of(1, 2, 4), SemVer.of(1, 2, 3)]);
     * const group = O.getOrThrow(R.get(groups, "1.2"));
     * pipe(group, A.map((version) => version.toString()), A.join(", ")) // => "1.2.3, 1.2.4"
     * ```
     */
    (
      strategy: "major" | "minor" | "patch"
    ): (versions: ReadonlyArray<SemVer>) => R.ReadonlyRecord.GroupByResult<string, ReadonlyArray<SemVer>>
  } = F.dual(
    2,
    (
      versions: ReadonlyArray<SemVer>,
      strategy: "major" | "minor" | "patch"
    ): R.ReadonlyRecord.GroupByResult<string, ReadonlyArray<SemVer>> =>
      A.groupBy(F.pipe(versions, SemVer.sort), (version) =>
        Match.value(strategy).pipe(
          Match.when("major", () => `${version.major}`),
          Match.when("minor", () => `${version.major}.${version.minor}`),
          Match.when("patch", () => `${version.major}.${version.minor}.${version.patch}`),
          Match.exhaustive
        )
      )
  )

  /**
   * The highest version for each distinct major version, ascending.
   *
   * **Example** (Collect versions with latestByMajor)
   *
   * ```ts
   * import * as A from "effect/Array";
   * import { pipe } from "effect/Function";
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * const versions = [SemVer.of(2, 0, 0), SemVer.of(1, 0, 0), SemVer.of(1, 0, 1)];
   * pipe(SemVer.latestByMajor(versions), A.map((version) => version.toString()), A.join(", ")) // => "1.0.1, 2.0.0"
   * ```
   *
   * @category combinators
   */
  static latestByMajor(versions: ReadonlyArray<SemVer>): ReadonlyArray<SemVer> {
    return latestBy(versions, (version) => version.major)
  }

  /**
   * The highest version for each distinct major.minor pair, ascending.
   *
   * **Example** (Collect versions with latestByMinor)
   *
   * ```ts
   * import * as A from "effect/Array";
   * import { pipe } from "effect/Function";
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * const versions = [SemVer.of(2, 0, 0), SemVer.of(1, 0, 0), SemVer.of(1, 0, 1)];
   * pipe(SemVer.latestByMinor(versions), A.map((version) => version.toString()), A.join(", ")) // => "1.0.1, 2.0.0"
   * ```
   *
   * @category combinators
   */
  static latestByMinor(versions: ReadonlyArray<SemVer>): ReadonlyArray<SemVer> {
    return latestBy(versions, (version) => `${version.major}.${version.minor}`)
  }

  /**
   * Compare `this` to `that` per SemVer 2.0.0 precedence. Returns `-1`, `0`, or `1`.
   *
   * **Example** (Compare instance precedence)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 0, 0).compare(SemVer.of(2, 0, 0)) // => -1
   * ```
   *
   * @category combinators
   */
  compare(that: SemVer): -1 | 0 | 1 {
    return compareParts(this, that)
  }

  /**
   * Test whether `this > that`.
   *
   * **Example** (Test greater precedence through an instance)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(3, 0, 0).gt(SemVer.of(2, 0, 0)) // => true
   * ```
   *
   * @category predicates
   */
  gt(that: SemVer): boolean {
    return this.compare(that) === 1
  }

  /**
   * Test whether `this >= that`.
   *
   * **Example** (Include equal precedence through an instance)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 0, 0).gte(SemVer.of(1, 0, 0)) // => true
   * ```
   *
   * @category predicates
   */
  gte(that: SemVer): boolean {
    return this.compare(that) >= 0
  }

  /**
   * Test whether `this < that`.
   *
   * **Example** (Test lower precedence through an instance)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 0, 0).lt(SemVer.of(2, 0, 0)) // => true
   * ```
   *
   * @category predicates
   */
  lt(that: SemVer): boolean {
    return this.compare(that) === -1
  }

  /**
   * Test whether `this <= that`.
   *
   * **Example** (Include equal lower precedence through an instance)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 0, 0).lte(SemVer.of(1, 0, 0)) // => true
   * ```
   *
   * @category predicates
   */
  lte(that: SemVer): boolean {
    return this.compare(that) <= 0
  }

  /**
   * Test whether `this` equals `that` (ignores build metadata).
   *
   * **Example** (Ignore build metadata in equality through an instance)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 0, 0, [], ["a"]).equal(SemVer.of(1, 0, 0, [], ["b"])) // => true
   * ```
   *
   * @category predicates
   */
  equal(that: SemVer): boolean {
    return this.compare(that) === 0
  }

  /**
   * Test whether `this` does not equal `that` (ignores build metadata).
   *
   * **Example** (Detect different precedence through an instance)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 0, 0).neq(SemVer.of(2, 0, 0)) // => true
   * ```
   *
   * @category predicates
   */
  neq(that: SemVer): boolean {
    return this.compare(that) !== 0
  }

  /**
   * Whether this is a prerelease version.
   *
   * **Example** (Identify a prerelease)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 2, 3, ["rc", 1]).isPrerelease // => true
   * ```
   *
   * @category predicates
   */
  get isPrerelease(): boolean {
    return A.isReadonlyArrayNonEmpty(this.prerelease)
  }

  /**
   * Whether this is a stable (non-prerelease) version.
   *
   * **Example** (Identify a stable version)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 2, 3).isStable // => true
   * ```
   *
   * @category predicates
   */
  get isStable(): boolean {
    return A.isReadonlyArrayEmpty(this.prerelease)
  }

  /**
   * Version bumping operations, grouped for discoverability.
   *
   * **Example** (Access grouped bump operations)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 2, 3).bump.minor().toString() // => "1.3.0"
   * ```
   *
   * @category getters
   */
  get bump(): SemVerBump {
    return new SemVerBump(this)
  }

  /**
   * Supports Effect structural equality using exact prerelease identifiers while ignoring build metadata.
   *
   * **Example** (Compare structural equality across builds)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as Eq from "effect/Equal";
   *
   * const left = SemVer.of(1, 2, 3, ["rc", 1], ["a"]);
   * const right = SemVer.of(1, 2, 3, ["rc", 1], ["b"]);
   * Eq.equals(left, right) // => true
   * ```
   *
   * @category predicates
   */
  [Eq.symbol](that: unknown): boolean {
    if (!SemVer.is(that)) return false
    return (
      this.major === that.major &&
      this.minor === that.minor &&
      this.patch === that.patch &&
      this.prerelease.length === that.prerelease.length &&
      A.every(this.prerelease, (v, i) => v === that.prerelease[i])
    )
  }

  /**
   * Hashes the canonical version without build metadata so structurally equal versions share a hash.
   *
   * **Example** (Hash equal versions across builds)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as Hash from "effect/Hash";
   *
   * const left = SemVer.of(1, 2, 3, [], ["a"]);
   * const right = SemVer.of(1, 2, 3, [], ["b"]);
   * Hash.hash(left) === Hash.hash(right) // => true
   * ```
   *
   * @category combinators
   */
  [Hash.symbol](): number {
    return Hash.string(
      formatVersion({
        major: this.major,
        minor: this.minor,
        patch: this.patch,
        prerelease: this.prerelease,
        build: []
      })
    )
  }

  /**
   * The canonical `major.minor.patch[-prerelease][+build]` string.
   *
   * **Example** (Format prerelease and build metadata)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 2, 3, ["rc", 1], ["build"]).toString() // => "1.2.3-rc.1+build"
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return formatVersion(this)
  }

  /**
   * Returns the canonical version string for Node.js custom inspection.
   *
   * **Example** (Inspect the canonical version string)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   * import { inspect } from "node:util";
   *
   * inspect(SemVer.of(1, 2, 3)) // => "1.2.3"
   * ```
   *
   * @category formatting
   */
  [Symbol.for("nodejs.util.inspect.custom")](): string {
    return this.toString()
  }
}
export declare namespace SemVer {
  /**
   * `SemVer` as it is encoded.
   *
   * @see {@link SemVer} for the schema that checks fields such as `major` and `minor`
   * @category models
   */
  export interface Encoded {
    readonly major: number
    readonly minor: number
    readonly patch: number
    readonly prerelease: ReadonlyArray<string | number>
    readonly build: ReadonlyArray<string>
  }
}

/**
 * The component whose bump exceeded the safe-integer cap.
 *
 * **Example** (Validate an overflow component)
 *
 * ```ts
 * import { SemVerBumpComponent } from "@beep/semver/SemVer";
 * import * as S from "effect/Schema";
 *
 * S.is(SemVerBumpComponent)("prerelease") // => true
 * S.is(SemVerBumpComponent)("hotfix") // => false
 * ```
 *
 * @see {@link SemVerBumpComponent.Encoded} for the input alternatives including `"major"` and `"minor"`
 * @see {@link SemVerBumpOverflowError} for the error that identifies the overflowing component
 * @category models
 */
// literal-case: the version components as SemVer and node-semver name them
export const SemVerBumpComponent = LiteralKit(["major", "minor", "patch", "prerelease"]).pipe(
  $I.annotate("SemVerBumpComponent", { description: "The component whose bump exceeded the safe-integer cap." })
)
export type SemVerBumpComponent = typeof SemVerBumpComponent.Type
export declare namespace SemVerBumpComponent {
  /**
   * `SemVerBumpComponent` as it is encoded.
   *
   * @see {@link SemVerBumpComponent} for the schema that distinguishes the cases including `"major"` and `"minor"`
   * @category models
   */
  export type Encoded = "major" | "minor" | "patch" | "prerelease"
}

/**
 * A SemVer bump exceeded the safe-integer cap.
 *
 * **Example** (Inspect a bump overflow)
 *
 * ```ts
 * import { SemVerBumpOverflowError } from "@beep/semver/SemVer";
 *
 * const error = SemVerBumpOverflowError.make({ component: "major", cause: undefined });
 * error.component // => "major"
 * ```
 *
 * @see {@link SemVerBumpOverflowError.Encoded} for fields such as `_tag` and `component`
 * @see {@link SemVerBumpComponent} for the version components that can overflow
 * @category errors
 */
export class SemVerBumpOverflowError extends S.TaggedError<SemVerBumpOverflowError, { readonly brand: unique symbol }>(
  $I.id("SemVerBumpOverflowError")
)(
  "SemVerBumpOverflowError",
  {
    component: SemVerBumpComponent.pipe(S.annotateKey({ description: "The component that overflowed." })),
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The underlying schema validation failure." })
    )
  },
  {
    description: "A SemVer bump exceeded the safe-integer cap."
  }
) {
  static readonly is = S.is(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )

  /**
   * Explains which component would exceed the safe-integer cap during a bump.
   *
   * **Example** (Read an overflow invariant message)
   *
   * ```ts
   * import { SemVerBumpOverflowError } from "@beep/semver/SemVer";
   *
   * const error = SemVerBumpOverflowError.make({ component: "patch", cause: undefined });
   * error.message // => "SemVerBump invariant violated: bumping \"patch\" would exceed Number.MAX_SAFE_INTEGER (9007199254740991)"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `SemVerBump invariant violated: bumping "${this.component}" would exceed Number.MAX_SAFE_INTEGER (${Number.MAX_SAFE_INTEGER})`
  }
}
export declare namespace SemVerBumpOverflowError {
  /**
   * `SemVerBumpOverflowError` as it is encoded.
   *
   * @see {@link SemVerBumpOverflowError} for the schema that checks fields such as `_tag` and `component`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SemVerBumpOverflowError"
    readonly component: "major" | "minor" | "patch" | "prerelease"
    readonly cause: S.Json
  }
}

const overflow: {
  (cause: unknown, component: SemVerBumpComponent): never
  (component: SemVerBumpComponent): (cause: unknown) => never
} = F.dual(2, (cause: unknown, component: SemVerBumpComponent): never =>
  defect(SemVerBumpOverflowError.make({ component, cause }))
)

/**
 * Grouped bump operations returned by the {@link SemVer.bump} accessor
 * (`v.bump.minor()`) — `bump` is an instance **getter**, not a static, so it
 * is always reached through a `SemVer` instance. Every operation returns a
 * new {@link SemVer}; build metadata never survives a bump.
 *
 * **Details**
 *
 * `major`/`minor`/`patch` always increment the requested component, whether
 * or not the receiver is a prerelease — this deliberately diverges from
 * node-semver, where `inc("2.0.0-beta.1", "major")` answers `"2.0.0"` (the
 * release target of an in-progress prerelease, not a further increment). Here
 * the same call answers `"3.0.0"`.
 *
 * **Example** (Bump patch, minor and prerelease versions)
 *
 * ```ts
 * import { SemVer } from "@beep/semver/SemVer";
 *
 * const v = SemVer.of(1, 2, 3);
 * v.bump.patch().toString() // => "1.2.4"
 * v.bump.minor().toString() // => "1.3.0"
 * v.bump.prerelease("rc").toString() // => "1.2.4-rc.0"
 * ```
 *
 * @category combinators
 */
export class SemVerBump {
  private readonly v: SemVer

  constructor(v: SemVer) {
    this.v = v
  }

  /**
   * Bump major (resets minor, patch, prerelease, build).
   *
   * **Example** (Increment the major component)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 2, 3, ["rc", 1], ["build"]).bump.major().toString() // => "2.0.0"
   * ```
   *
   * @category combinators
   */
  major(): SemVer {
    return Result.match(
      Result.try(() => SemVer.make({ major: this.v.major + 1, minor: 0, patch: 0, prerelease: [], build: [] })),
      { onFailure: overflow("major"), onSuccess: F.identity }
    )
  }

  /**
   * Bump minor (resets patch, prerelease, build).
   *
   * **Example** (Increment the minor component)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 2, 3, ["rc", 1], ["build"]).bump.minor().toString() // => "1.3.0"
   * ```
   *
   * @category combinators
   */
  minor(): SemVer {
    return Result.match(
      Result.try(() =>
        SemVer.make({ major: this.v.major, minor: this.v.minor + 1, patch: 0, prerelease: [], build: [] })
      ),
      { onFailure: overflow("minor"), onSuccess: F.identity }
    )
  }

  /**
   * Bump patch (resets prerelease, build).
   *
   * **Example** (Increment the patch component)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 2, 3, ["rc", 1], ["build"]).bump.patch().toString() // => "1.2.4"
   * ```
   *
   * @category combinators
   */
  patch(): SemVer {
    return Result.match(
      Result.try(() =>
        SemVer.make({
          major: this.v.major,
          minor: this.v.minor,
          patch: this.v.patch + 1,
          prerelease: [],
          build: []
        })
      ),
      { onFailure: overflow("patch"), onSuccess: F.identity }
    )
  }

  /**
   * Bump prerelease, optionally with a named identifier. Node-semver
   * compatible: a stable version starts a prerelease of the next patch
   * (`1.0.0` → `1.0.1-0`), switching identifiers resets the counter, and a
   * trailing numeric identifier increments.
   *
   * **Example** (Advance and switch prerelease identifiers)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * const v = SemVer.of(1, 0, 0);
   * const rc = v.bump.prerelease("rc");
   * v.bump.prerelease().toString() // => "1.0.1-0"
   * rc.bump.prerelease().toString() // => "1.0.1-rc.1"
   * rc.bump.prerelease("beta").toString() // => "1.0.1-beta.0"
   * ```
   *
   * @category combinators
   */
  prerelease(id?: string): SemVer {
    const { major, minor, patch } = this.v
    const pre = this.v.prerelease

    const named = O.fromUndefinedOr(id)

    if (A.isReadonlyArrayEmpty(pre)) {
      return Result.match(
        Result.try(() =>
          SemVer.make({
            major,
            minor,
            patch: patch + 1,
            prerelease: O.match(named, { onNone: () => [0], onSome: (one) => [one, 0] }),
            build: []
          })
        ),
        { onFailure: overflow("patch"), onSuccess: F.identity }
      )
    }

    const switched = O.filter(named, (one) => !(P.isString(pre[0]) && pre[0] === one))
    if (O.isSome(switched)) {
      return SemVer.make({ major, minor, patch, prerelease: [switched.value, 0], build: [] })
    }

    const last = pre[pre.length - 1]
    if (P.isNumber(last)) {
      const next: Array<string | number> = [...pre]
      next[next.length - 1] = last + 1
      return Result.match(
        Result.try(() => SemVer.make({ major, minor, patch, prerelease: next, build: [] })),
        { onFailure: overflow("prerelease"), onSuccess: F.identity }
      )
    }

    return SemVer.make({ major, minor, patch, prerelease: [...pre, 0], build: [] })
  }

  /**
   * Strip prerelease and build, keeping major.minor.patch.
   *
   * **Example** (Remove prerelease and build metadata)
   *
   * ```ts
   * import { SemVer } from "@beep/semver/SemVer";
   *
   * SemVer.of(1, 2, 3, ["rc", 1], ["build"]).bump.release().toString() // => "1.2.3"
   * ```
   *
   * @category combinators
   */
  release(): SemVer {
    return SemVer.make({
      major: this.v.major,
      minor: this.v.minor,
      patch: this.v.patch,
      prerelease: [],
      build: []
    })
  }
}
