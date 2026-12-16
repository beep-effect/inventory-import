/**
 * The duration a caller hands an option bag, kept in the representation the caller wrote.
 *
 * @packageDocumentation
 */

import type * as Duration from "effect/Duration"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./identity.ts"

// Every representation `Duration.Input` admits.
const DurationInputShape = S.Union([
  S.Duration,
  S.Finite,
  S.BigInt,
  S.String,
  S.Tuple([S.Finite, S.Finite]),
  S.Record(S.String, S.Finite)
]).pipe(withStatics((schema) => ({ is: S.is(schema) })))

/**
 * An Effect `Duration.Input`, kept in the representation the caller wrote: a `Duration`, a millisecond count, a bigint
 * of nanoseconds, a `"5 seconds"` string, an `[seconds, nanos]` pair or a unit record.
 *
 * **Gotchas**
 *
 * Finite numeric counts only: an unlimited budget must be `Duration.infinity` or the string `Infinity`, never a bare
 * non-finite number. This schema retains the caller's `Duration.Input` representation for option-bag budgets.
 *
 * **Example** (Accept a duration spelled as text)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { DurationInput } from "./durationInput.ts"
 *
 * S.is(DurationInput)("150 millis") // => true
 * ```
 *
 * @see {@link DurationInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const DurationInput = S.declare<Duration.Input>((input): input is Duration.Input =>
  DurationInputShape.is(input)
).pipe(
  $I.annotate("DurationInput", {
    description: "An Effect Duration.Input, kept in the representation the caller wrote."
  })
)

/**
 * The decoded {@link DurationInput}: an Effect `Duration.Input`.
 *
 * @category models
 */
export type DurationInput = typeof DurationInput.Type

export declare namespace DurationInput {
  /**
   * {@link DurationInput} as it is encoded: the same `Duration.Input`, unchanged.
   *
   * @see {@link DurationInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Duration.Input
}
