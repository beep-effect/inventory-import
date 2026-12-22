/**
 * Single SemVer comparators (an operator paired with a version) and their
 * typed parse error.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ComparatorOperator } from "./ComparatorOperator.schema.ts"
import { SemVer } from "./SemVer.ts"
import { formatComparator, parseComparator } from "./internal/grammar.ts"
import { $I } from "./internal/identity.ts"

/**
 * Indicates that a string could not be parsed as a single comparator.
 *
 * **Details**
 *
 * Raised by {@link Comparator.parse}. The decode direction of
 * {@link Comparator.FromString} reports the same failure through a generic
 * `Schema` parse error instead of this class, carrying the same message.
 *
 * **Example** (Report a parse failure)
 *
 * ```ts
 * import { InvalidComparatorError } from "@beep/semver/Comparator";
 *
 * const error = InvalidComparatorError.make({ input: "bad", position: 0 });
 * error.message // => "Invalid comparator: \"bad\" at position 0"
 * ```
 *
 * @see {@link InvalidComparatorError.Encoded} for fields such as `input` and `_tag`
 * @category errors
 */
export class InvalidComparatorError extends S.TaggedError<
  InvalidComparatorError,
  {
    readonly brand: unique symbol
  }
>($I.id("InvalidComparatorError"))(
  "InvalidComparatorError",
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
    description: "Indicates that a string could not be parsed as a single comparator."
  }
) {
  /**
   * Builds a readable failure message from the structured error fields.
   *
   * **Details**
   *
   * The optional position is included when provided.
   *
   * **Example** (Report a parse failure)
   *
   * ```ts
   * import { InvalidComparatorError } from "@beep/semver/Comparator";
   *
   * const error = InvalidComparatorError.make({ input: "bad", position: 0 });
   * error.message // => "Invalid comparator: \"bad\" at position 0"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const base = `Invalid comparator: "${this.input}"`
    return O.match(O.fromUndefinedOr(this.position), {
      onNone: () => base,
      onSome: (position) => `${base} at position ${position}`
    })
  }
}
export declare namespace InvalidComparatorError {
  /**
   * `InvalidComparatorError` as it is encoded.
   *
   * @see {@link InvalidComparatorError} for the schema that checks fields such as `input` and `_tag`
   * @category models
   */
  export interface Encoded {
    readonly input: string
    readonly _tag: "InvalidComparatorError"
    readonly position?: number
  }
}

/**
 * A single version constraint: a comparison operator applied to a version. Comparator strings accept an optional operator prefix (`=`, `>`, `>=`, `<`, `<=`) followed by a complete version; a missing operator means `=`. Wildcards and range sugar are not allowed — those belong to `Range`.
 *
 * **Details**
 *
 * Comparator strings accept an optional operator prefix (`=`, `>`, `>=`,
 * `<`, `<=`) followed by a complete version; a missing operator means `=`.
 * Wildcards and range sugar are not allowed — those belong to `Range`.
 *
 * **Example** (Test a version against a comparator)
 *
 * ```ts
 * import { Comparator } from "@beep/semver/Comparator";
 * import { SemVer } from "@beep/semver/SemVer";
 * import * as Effect from "effect/Effect";
 *
 * const program = Effect.gen(function* () {
 *   const comparator = yield* Comparator.parse(">=1.2.3");
 *   const version = yield* SemVer.parse("2.0.0");
 *   return comparator.test(version);
 * });
 *
 * Effect.runSync(program) // => true
 * ```
 *
 * @see {@link Comparator.Encoded} for the `operator` and `version` fields
 * @see {@link SemVer} for the complete version used as the bound
 * @see {@link ComparatorOperator} for the available comparison operators
 * @see {@link Comparator.FromString} for the codec for a single constraint written as text
 * @category models
 */
export class Comparator extends S.Class<
  Comparator,
  {
    readonly brand: unique symbol
  }
>($I.id("Comparator"))(
  {
    /** The relational operator applied to `version`; a missing prefix in the source string means `=`. */
    operator: ComparatorOperator.pipe(
      S.annotateKey({
        description: "The relational operator applied to `version`; a missing prefix in the source string means `=`."
      })
    ),
    /** The version the operator is applied against. */
    version: SemVer.pipe(S.annotateKey({ description: "The version the operator is applied against." }))
  },
  {
    description:
      "A single version constraint: a comparison operator applied to a version. Comparator strings accept an optional operator prefix (`=`, `>`, `>=`, `<`, `<=`) followed by a complete version; a missing operator means `=`. Wildcards and range sugar are not allowed — those belong to `Range`."
  }
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Schema transformation between the comparator string (e.g. `">=1.2.3"`)
   * and {@link Comparator}.
   *
   * **Example** (Decode a constraint string)
   *
   * ```ts
   * import { Comparator } from "@beep/semver/Comparator";
   * import * as Effect from "effect/Effect";
   * import * as S from "effect/Schema";
   *
   * const value = Effect.runSync(S.decodeEffect(Comparator.FromString)(">=1.2.3"));
   * value.toString() // => ">=1.2.3"
   * ```
   *
   * @category models
   */
  static readonly FromString: S.Codec<Comparator, string> & {
    readonly decodeEffect: (input: string) => Effect.Effect<Comparator, S.SchemaError>
    readonly encodeUnknownEffect: (input: unknown) => Effect.Effect<string, S.SchemaError>
  } = S.String.pipe(
    S.decodeTo(
      Comparator,
      SchemaTransformation.transformEffect<Comparator.Encoded, string>({
        decode: (input: string) => {
          const result = parseComparator(input)
          return result.ok
            ? Effect.succeed(result.value)
            : Effect.fail(
                new SchemaIssue.InvalidValue(
                  { message: `Invalid comparator: "${result.input}" at position ${result.position}` },
                  input
                )
              )
        },
        encode: (parts) => Effect.succeed(formatComparator(parts))
      })
    ),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema)
    }))
  )

  /**
   * Parse a comparator string (e.g. `">=1.2.3"`), synchronously, returning a
   * `Result` instead of an `Effect`.
   *
   * **Details**
   *
   * {@link Comparator.parse} is defined in terms of this function; the two
   * never diverge. Reach for the `Effect` variant inside Effect code — it
   * carries the `Comparator.parse` tracing span — and for this one at
   * synchronous boundaries.
   *
   * **Example** (Parse a comparator synchronously)
   *
   * ```ts
   * import { Comparator } from "@beep/semver/Comparator";
   * import * as Result from "effect/Result";
   *
   * const ok = Result.getOrThrow(Comparator.parseResult(">=1.2.3"));
   * ok.operator // => ">="
   * ```
   *
   * @category converting
   */
  static parseResult(input: string): Result.Result<Comparator, InvalidComparatorError> {
    const result = parseComparator(input)
    if (!result.ok) {
      return Result.fail(
        InvalidComparatorError.make({
          input: result.input,
          position: result.position
        })
      )
    }
    return Result.succeed(
      Comparator.make({
        operator: result.value.operator,
        version: SemVer.make(result.value.version)
      })
    )
  }

  /**
   * Parse a comparator string (e.g. `">=1.2.3"`). Defined in terms of
   * {@link Comparator.parseResult} — synchronous callers can use that variant
   * directly.
   *
   * **Example** (Parse a constraint in Effect)
   *
   * ```ts
   * import { Comparator } from "@beep/semver/Comparator";
   * import * as Effect from "effect/Effect";
   *
   * const value = Effect.runSync(Comparator.parse(">=1.2.3"));
   * value.toString() // => ">=1.2.3"
   * ```
   *
   * @category converting
   */
  static readonly parse = Effect.fn("Comparator.parse")((input: string) =>
    Effect.fromResult(Comparator.parseResult(input))
  )

  /**
   * Test whether a version satisfies this comparator.
   *
   * **Example** (Match a version)
   *
   * ```ts
   * import { Comparator } from "@beep/semver/Comparator";
   * import { SemVer } from "@beep/semver/SemVer";
   * import * as Effect from "effect/Effect";
   *
   * const comparator = Effect.runSync(Comparator.parse(">=1.2.3"));
   * comparator.test(SemVer.of(2, 0, 0)) // => true
   * ```
   *
   * @category predicates
   */
  test(version: SemVer): boolean {
    const cmp = version.compare(this.version)
    return ComparatorOperator.match(this.operator, {
      "=": () => cmp === 0,
      ">": () => cmp > 0,
      ">=": () => cmp >= 0,
      "<": () => cmp < 0,
      "<=": () => cmp <= 0
    })
  }

  /**
   * The comparator string; the `=` operator is implicit.
   *
   * **Example** (Format a constraint)
   *
   * ```ts
   * import { Comparator } from "@beep/semver/Comparator";
   * import * as Effect from "effect/Effect";
   *
   * const value = Effect.runSync(Comparator.parse(">=1.2.3"));
   * value.toString() // => ">=1.2.3"
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return formatComparator(this)
  }

  /**
   * Formats this constraint for Node.js custom inspection.
   *
   * **Example** (Format a constraint)
   *
   * ```ts
   * import { Comparator } from "@beep/semver/Comparator";
   * import * as Effect from "effect/Effect";
   *
   * const value = Effect.runSync(Comparator.parse(">=1.2.3"));
   * value.toString() // => ">=1.2.3"
   * ```
   *
   * @category formatting
   */
  [Symbol.for("nodejs.util.inspect.custom")](): string {
    return this.toString()
  }
}
export declare namespace Comparator {
  /**
   * `Comparator` as it is encoded.
   *
   * @see {@link Comparator} for the schema that checks the `operator` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly operator: "=" | ">" | ">=" | "<" | "<="
    readonly version: {
      readonly major: number
      readonly minor: number
      readonly patch: number
      readonly prerelease: ReadonlyArray<string | number>
      readonly build: ReadonlyArray<string>
    }
  }
}
