/**
 * The compile-time caps of the glob engine and the guard error raised when a pattern exceeds one. Every cap is a positive safe integer.
 *
 * @packageDocumentation
 */

import * as Equivalence from "effect/Equivalence"
import { dual, identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as N from "@beep/utils/Number"

import { $I } from "./identity.ts"

/**
 * A programmer-supplied glob cap is not a positive safe integer.
 *
 * **Example** (Describe an invalid internal cap)
 *
 * ```ts
 * import { InvalidCap } from "./limits.ts";
 *
 * const error = InvalidCap.make({ message: "The expansion cap must be a positive safe integer." });
 *
 * error.message // => "The expansion cap must be a positive safe integer."
 * ```
 *
 * @category errors
 */
export class InvalidCap extends S.TaggedError<InvalidCap, { readonly brand: unique symbol }>($I.id("InvalidCap"))(
  "InvalidCap",
  {
    message: S.String.pipe(S.annotateKey({ description: "Why the programmer-supplied internal cap is invalid." }))
  },
  {
    description: "A programmer-supplied glob cap is not a positive safe integer."
  }
) {}

export declare namespace InvalidCap {
  /**
   * `InvalidCap` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidCap"
    readonly message: string
  }
}

/**
 * Hard cap on pattern length.
 *
 * **Details**
 *
 * Upstream minimatch's MAX_PATTERN_LENGTH (64KB).
 *
 * **Example** (Inspect the pattern length cap)
 *
 * ```ts
 * import { MAX_PATTERN_LENGTH } from "./limits.ts";
 *
 * MAX_PATTERN_LENGTH // => 65536
 * ```
 *
 * @category constants
 */
export const MAX_PATTERN_LENGTH = 1024 * 64

/**
 * Default brace-expansion output budget.
 *
 * **Details**
 *
 * Upstream brace-expansion's EXPANSION_MAX.
 *
 * **Example** (Inspect the brace expansion budget)
 *
 * ```ts
 * import { EXPANSION_MAX } from "./limits.ts";
 *
 * EXPANSION_MAX // => 100000
 * ```
 *
 * @category constants
 */
export const EXPANSION_MAX = 100_000

/**
 * Default bound on non-adjacent globstar backtracking.
 *
 * **Details**
 *
 * Upstream minimatch.
 *
 * **Example** (Inspect the globstar backtracking bound)
 *
 * ```ts
 * import { MAX_GLOBSTAR_RECURSION } from "./limits.ts";
 *
 * MAX_GLOBSTAR_RECURSION // => 200
 * ```
 *
 * @category constants
 */
export const MAX_GLOBSTAR_RECURSION = 200

/**
 * Bound on the total pattern cells copied while splitting `**` + `..` rows.
 *
 * **Details**
 *
 * Upstream minimatch 11.0.8's maxSplitCells. The row cap alone lets long rows
 * each be copied in full, so the copied-cell total is bounded too.
 *
 * **Example** (Inspect the split cell bound)
 *
 * ```ts
 * import { MAX_SPLIT_CELLS } from "./limits.ts";
 *
 * MAX_SPLIT_CELLS // => 1000000
 * ```
 *
 * @category constants
 */
export const MAX_SPLIT_CELLS = 1_000_000

/**
 * Default extglob parse depth; over-nesting degrades to literal.
 *
 * **Details**
 *
 * Upstream minimatch.
 *
 * **Example** (Inspect the extglob parse depth)
 *
 * ```ts
 * import { MAX_EXTGLOB_RECURSION } from "./limits.ts";
 *
 * MAX_EXTGLOB_RECURSION // => 2
 * ```
 *
 * @category constants
 */
export const MAX_EXTGLOB_RECURSION = 2

/**
 * House parity constant for the NEW depth guards (yaml/jsonc precedent).
 *
 * **Example** (Inspect the nesting depth bound)
 *
 * ```ts
 * import { MAX_NESTING_DEPTH } from "./limits.ts";
 *
 * MAX_NESTING_DEPTH // => 256
 * ```
 *
 * @category constants
 */
export const MAX_NESTING_DEPTH = 256

/**
 * Identifies a pattern-length, brace-expansion-budget or nesting-depth guard failure.
 *
 * **Example** (Recognize a pattern length guard reason)
 *
 * ```ts
 * import { GuardReason } from "./limits.ts";
 * import * as S from "effect/Schema";
 *
 * S.is(GuardReason)("PatternTooLong") // => true
 * ```
 *
 * @category models
 */
export const GuardReason = LiteralKit(["PatternTooLong", "ExpansionBudgetExceeded", "NestingDepthExceeded"]).pipe(
  $I.annotate("GuardReason", {
    description: "Identifies a pattern-length, brace-expansion-budget or nesting-depth guard failure."
  })
)
export type GuardReason = typeof GuardReason.Type

export declare namespace GuardReason {
  /**
   * `GuardReason` as it is encoded.
   *
   * @category models
   */
  export type Encoded = "PatternTooLong" | "ExpansionBudgetExceeded" | "NestingDepthExceeded"
}

/**
 * A finite guard measurement or positive infinity when an expansion count overflows.
 *
 * **Example** (Recognizing an overflow measurement)
 *
 * ```ts
 * import * as S from "effect/Schema";
 * import { GuardMeasurement } from "./limits.ts";
 *
 * S.is(GuardMeasurement)(Infinity) // => true
 * ```
 *
 * @category models
 */
export const GuardMeasurement = S.Union([
  S.Finite,
  S.declare((value): value is number => value === Number.POSITIVE_INFINITY, {
    description: "The positive-infinity sentinel produced by expansion-count overflow.",
    toCodecArbitrary: () =>
      S.link<number>()(S.Null, {
        decode: SchemaGetter.transform(() => Number.POSITIVE_INFINITY),
        encode: SchemaGetter.forbiddenEncoding
      }),
    toEquivalence: Equivalence.strictEqual<number>
  })
]).pipe(
  $I.annotate("GuardMeasurement", {
    description: "A finite guard measurement or positive infinity when an expansion count overflows."
  })
)
export type GuardMeasurement = typeof GuardMeasurement.Type

export declare namespace GuardMeasurement {
  /**
   * `GuardMeasurement` as it is encoded.
   *
   * @category models
   */
  export type Encoded = number
}

/**
 * The internal compile-time guard signal converted by the facades into GlobPatternError.
 *
 * **Details**
 *
 * The engine throws it; ONLY the facade
 * (GlobPattern.compile / the schema check) catches it and materializes the
 * typed GlobPatternError.
 *
 * **Gotchas**
 *
 * Match-time code paths never throw it — matches() is
 * total.
 *
 * **Example** (Inspect an expansion overflow signal)
 *
 * ```ts
 * import { GuardExceeded } from "./limits.ts";
 *
 * const error = GuardExceeded.fromReason("ExpansionBudgetExceeded", 100_000, Infinity);
 *
 * error.message // => "ExpansionBudgetExceeded: limit 100000, actual Infinity"
 * ```
 *
 * @category errors
 */
export class GuardExceeded extends S.TaggedError<GuardExceeded, { readonly brand: unique symbol }>(
  $I.id("GuardExceeded")
)(
  "GuardExceeded",
  {
    reason: GuardReason.pipe(S.annotateKey({ description: "The compile-time guard whose cap was exceeded." })),
    limit: S.Finite.pipe(S.annotateKey({ description: "The finite cap enforced by the compile-time guard." })),
    actual: GuardMeasurement.pipe(
      S.annotateKey({
        description: "The measured value, including Infinity when an expansion count overflows."
      })
    ),
    message: S.String.pipe(
      S.annotateKey({
        description: "The guard reason, limit and measured value rendered for the caller."
      })
    )
  },
  {
    description: "The internal compile-time guard signal converted by the facades into GlobPatternError."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)

  /**
   * Tells whether a value is the compile-time guard signal.
   *
   * **Example** (Recognize a guard signal)
   *
   * ```ts
   * import { GuardExceeded } from "./limits.ts"
   *
   * GuardExceeded.is(GuardExceeded.fromReason("NestingDepthExceeded", 256, 257)) // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Identifies the raw guard signal with the standard error name.
   *
   * **Example** (Inspect the raw signal name)
   *
   * ```ts
   * import { GuardExceeded } from "./limits.ts";
   *
   * const error = GuardExceeded.fromReason("PatternTooLong", 65_536, 65_537);
   *
   * error.name // => "Error"
   * ```
   *
   * @category constants
   */
  override readonly name = "Error"

  /**
   * Construct a guard signal with its standard diagnostic message.
   *
   * **Example** (Render a pattern length diagnostic)
   *
   * ```ts
   * import { GuardExceeded } from "./limits.ts";
   *
   * const error = GuardExceeded.fromReason("PatternTooLong", 65_536, 65_537);
   *
   * error.message // => "PatternTooLong: limit 65536, actual 65537"
   * ```
   *
   * @category constructors
   */
  static readonly fromReason: {
    /**
     * Data-first: the reason, the limit and the value that passed it.
     *
     * **Example** (Name a passed limit)
     *
     * ```ts
     * import { GuardExceeded } from "./limits.ts"
     *
     * GuardExceeded.fromReason("PatternTooLong", 10, 12).message // => "PatternTooLong: limit 10, actual 12"
     * ```
     */
    (reason: GuardReason, limit: number, actual: number): GuardExceeded
    /**
     * Data-last: the limit and the value, then the reason.
     *
     * **Example** (Name a passed limit in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { GuardExceeded } from "./limits.ts"
     *
     * pipe("PatternTooLong", GuardExceeded.fromReason(10, 12)).limit // => 10
     * ```
     */
    (limit: number, actual: number): (reason: GuardReason) => GuardExceeded
  } = dual(3, (reason: GuardReason, limit: number, actual: number): GuardExceeded =>
    GuardExceeded.make({ reason, limit, actual, message: `${reason}: limit ${limit}, actual ${actual}` })
  )
}

export declare namespace GuardExceeded {
  /**
   * `GuardExceeded` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GuardExceeded"
    readonly reason: GuardReason.Encoded
    readonly limit: number
    readonly actual: number
    readonly message: string
  }
}

/**
 * Recognizes the internal compile-time guard signal, as `GuardExceeded.is` does.
 *
 * **Example** (Recognize a guard signal)
 *
 * ```ts
 * import { GuardExceeded, isGuardExceeded } from "./limits.ts";
 *
 * const error = GuardExceeded.fromReason("NestingDepthExceeded", 256, 257);
 *
 * isGuardExceeded(error) // => true
 * ```
 *
 * @category predicates
 */
export const isGuardExceeded: (u: unknown) => u is GuardExceeded = (u) => GuardExceeded.is(u)

/**
 * Validates programmer-supplied internal caps as positive safe integers.
 *
 * **Details**
 *
 * Internal caps are programmer-supplied.
 *
 * **Gotchas**
 *
 * A NaN or non-integer reaching a guard
 * can only come from code, is a wiring bug, and dies as a defect (walker
 * maxDepth rule) — it must never be coerced or clamped.
 *
 * **Example** (Validate an internal expansion cap)
 *
 * ```ts
 * import { assertCap } from "./limits.ts";
 *
 * assertCap("expansion", 100_000) // => 100000
 * ```
 *
 * @category predicates
 */
export const assertCap: N.CapAssertion = N.makeCapAssertion("@beep/glob", (message) => InvalidCap.make({ message }))

/**
 * Raises again a value thrown by code outside the engine, unchanged.
 *
 * **Example** (Raise a foreign value again)
 *
 * ```ts
 * import * as Result from "effect/Result"
 *
 * import { rethrowForeign } from "./limits.ts"
 *
 * const result = Result.try({ try: () => rethrowForeign("boom"), catch: (thrown) => thrown })
 * Result.isFailure(result) && result.failure // => "boom"
 * ```
 *
 * @category constructors
 */
export const rethrowForeign = (thrown: unknown): never => Result.getOrThrowWith(Result.fail(thrown), identity)
