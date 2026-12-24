/**
 * What a glob guard reports when a pattern is refused at compile time: which guard tripped, the value it measured, and
 * the brace-expansion ceiling. A `GlobPatternError` carries the first two, so a caller can name them.
 *
 * @packageDocumentation
 */

import * as Equivalence from "effect/Equivalence"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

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
 * import { EXPANSION_MAX } from "@beep/glob/GlobGuard";
 *
 * EXPANSION_MAX // => 100000
 * ```
 *
 * @category constants
 */
export const EXPANSION_MAX = 100_000

/**
 * Identifies a pattern-length, brace-expansion-budget or nesting-depth guard failure.
 *
 * **Example** (Recognize a pattern length guard reason)
 *
 * ```ts
 * import { GuardReason } from "@beep/glob/GlobGuard";
 * import * as S from "effect/Schema";
 *
 * S.is(GuardReason)("PatternTooLong") // => true
 * ```
 *
 * @see {@link GuardReason.Encoded} for the input alternatives including `"PatternTooLong"` and `"ExpansionBudgetExceeded"`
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
   * @see {@link GuardReason} for the schema that distinguishes the cases including `"PatternTooLong"` and `"ExpansionBudgetExceeded"`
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
 * import { GuardMeasurement } from "@beep/glob/GlobGuard";
 *
 * S.is(GuardMeasurement)(Infinity) // => true
 * ```
 *
 * @see {@link GuardMeasurement.Encoded} for the guard measurement supplied as a number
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
   * @see {@link GuardMeasurement} for the schema that checks the guard measurement supplied as a number
   * @category models
   */
  export type Encoded = number
}
