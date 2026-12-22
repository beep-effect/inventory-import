/**
 * The half-open valid-time interval `[validFrom, validTo)`: when a fact holds in the world, independent of when it
 * was recorded.
 *
 * **Details**
 *
 * Both bounds encode as epoch milliseconds. The open upper bound is `Option.none`, encoded as `null`; there is no
 * sentinel date.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * The fields of a valid-time interval, for entities that store the interval as flat columns.
 *
 * **Details**
 *
 * Spread the fields into an entity to keep its encoded columns flat. A flat entity spreading the field set does not
 * get {@link ValidIntervalOrderCheck}, so its encoded columns are unchanged.
 *
 * **Example** (Composing valid-time fields into a struct)
 *
 * ```ts
 * import { ValidIntervalFields } from "@beep/epistemics/ValidInterval/ValidIntervalModel"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * const Row = S.Struct({ ...ValidIntervalFields, name: S.String })
 * S.decodeOption(Row)({ name: "fact", validFrom: 1_000, validTo: null }).pipe(O.map((row) => row.name))
 * // => O.some("fact")
 * ```
 *
 * @category models
 */
export const ValidIntervalFields = {
  validFrom: S.DateTimeUtcFromMillis.pipe(
    $I.annotate("ValidFrom", {
      description: "Inclusive valid-time lower bound: when the fact started being true."
    }),
    S.annotateKey({ description: "Inclusive valid-time lower bound: when the fact started being true." })
  ),
  validTo: S.DateTimeUtcFromMillis.pipe(
    S.OptionFromNullOr,
    $I.annotate("ValidTo", {
      description: "Exclusive valid-time upper bound; absent while the fact is still held true."
    }),
    S.annotateKey({ description: "Exclusive valid-time upper bound; absent while the fact is still held true." })
  )
}

/**
 * The valid-time fields of any record that carries them: a {@link ValidInterval}, or an entity that spreads
 * {@link ValidIntervalFields}.
 *
 * @category models
 */
export type ValidIntervalView = S.Struct.Type<typeof ValidIntervalFields>

/**
 * Valid-time order: validTo, when present, is later than validFrom.
 *
 * **Details**
 *
 * Refuses an empty or inverted interval with "Expected validFrom to be earlier than validTo when validTo is
 * present."
 *
 * **Example** (Refusing an inverted interval)
 *
 * ```ts
 * import { ValidInterval } from "@beep/epistemics/ValidInterval/ValidIntervalModel"
 * import * as Result from "effect/Result"
 *
 * Result.isFailure(ValidInterval.decodeUnknownResult({ validFrom: 200, validTo: 100 })) // => true
 * ```
 *
 * @category models
 */
export const ValidIntervalOrderCheck = S.makeFilter(
  ({ validFrom, validTo }: { readonly validFrom: DateTime.Utc; readonly validTo: O.Option<DateTime.Utc> }) =>
    O.exists(validTo, (upper) => !DateTime.isLessThan(validFrom, upper))
      ? "Expected validFrom to be earlier than validTo when validTo is present."
      : undefined,
  { description: "Valid-time order: validTo, when present, is later than validFrom." }
)

/**
 * Half-open valid-time interval [validFrom, validTo) with an optional open upper bound.
 *
 * **Example** (Decoding an open valid-time interval)
 *
 * ```ts
 * import { ValidInterval } from "@beep/epistemics/ValidInterval/ValidIntervalModel"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * const interval = ValidInterval.decodeUnknownResult({ validFrom: 1_000, validTo: null })
 * Result.isSuccess(interval) && O.isNone(interval.success.validTo) // => true
 * ```
 *
 * @see {@link ValidInterval.Encoded} for the `validFrom` and `validTo` fields
 * @category models
 */
export class ValidInterval extends S.Opaque<ValidInterval, { readonly brand: unique symbol }>()(
  S.Struct(ValidIntervalFields)
    .check(ValidIntervalOrderCheck)
    .pipe(
      $I.annotate("ValidInterval", {
        description: "Half-open valid-time interval [validFrom, validTo) with an optional open upper bound."
      })
    )
) {
  static readonly is = S.is(ValidInterval)
  static readonly decodeUnknownResult = S.decodeUnknownResult(ValidInterval)
}

export declare namespace ValidInterval {
  /**
   * Encoded representation of {@link ValidInterval}.
   *
   * @see {@link ValidInterval} for the schema that checks the `validFrom` and `validTo` fields
   * @category models
   */
  export interface Encoded {
    readonly validFrom: number
    readonly validTo: number | null
  }
}
