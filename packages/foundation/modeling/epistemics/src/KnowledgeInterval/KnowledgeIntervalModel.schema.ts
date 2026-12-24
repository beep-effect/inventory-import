/**
 * The half-open transaction-time interval `[recordedAt, expiredAt)`: when a record was the system's current belief,
 * independent of when its fact held.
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
 * The fields of a transaction-time interval, for entities that store the interval as flat columns.
 *
 * **Details**
 *
 * Spread the fields into an entity to keep its encoded columns flat. A flat entity spreading the field set does not
 * get {@link KnowledgeIntervalOrderCheck}, so its encoded columns are unchanged.
 *
 * **Example** (Composing transaction-time fields into a struct)
 *
 * ```ts
 * import { KnowledgeIntervalFields } from "@beep/epistemics/KnowledgeInterval/KnowledgeIntervalModel"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * const Row = S.Struct({ ...KnowledgeIntervalFields, name: S.String })
 * S.decodeOption(Row)({ expiredAt: null, name: "fact", recordedAt: 1_000 }).pipe(O.map((row) => row.name))
 * // => O.some("fact")
 * ```
 *
 * @category models
 */
export const KnowledgeIntervalFields = {
  expiredAt: S.DateTimeUtcFromMillis.pipe(
    S.OptionFromNullOr,
    $I.annotate("ExpiredAt", {
      description: "Exclusive transaction-time upper bound; absent while the row is the current record."
    }),
    S.annotateKey({
      description: "Exclusive transaction-time upper bound; absent while the row is the current record."
    })
  ),
  recordedAt: S.DateTimeUtcFromMillis.pipe(
    $I.annotate("RecordedAt", {
      description: "Inclusive transaction-time lower bound: when this row became known."
    }),
    S.annotateKey({ description: "Inclusive transaction-time lower bound: when this row became known." })
  )
}

/**
 * The transaction-time fields of any record that carries them: a {@link KnowledgeInterval}, or an entity that
 * spreads {@link KnowledgeIntervalFields}.
 *
 * @category models
 */
export type KnowledgeIntervalView = S.Struct.Type<typeof KnowledgeIntervalFields>

/**
 * Knowledge-time order: expiredAt, when present, is later than recordedAt.
 *
 * **Details**
 *
 * Refuses an empty or inverted interval with "Expected recordedAt to be earlier than expiredAt when expiredAt is
 * present."
 *
 * **Example** (Refusing an inverted interval)
 *
 * ```ts
 * import { KnowledgeInterval } from "@beep/epistemics/KnowledgeInterval/KnowledgeIntervalModel"
 * import * as Result from "effect/Result"
 *
 * Result.isFailure(KnowledgeInterval.decodeUnknownResult({ recordedAt: 200, expiredAt: 100 })) // => true
 * ```
 *
 * @category models
 */
export const KnowledgeIntervalOrderCheck = S.makeFilter(
  ({ recordedAt, expiredAt }: { readonly recordedAt: DateTime.Utc; readonly expiredAt: O.Option<DateTime.Utc> }) =>
    O.exists(expiredAt, (upper) => !DateTime.isLessThan(recordedAt, upper))
      ? "Expected recordedAt to be earlier than expiredAt when expiredAt is present."
      : undefined,
  { description: "Knowledge-time order: expiredAt, when present, is later than recordedAt." }
)

/**
 * Half-open transaction-time interval [recordedAt, expiredAt) with an optional open upper bound.
 *
 * **Example** (Decoding a current knowledge interval)
 *
 * ```ts
 * import { KnowledgeInterval } from "@beep/epistemics/KnowledgeInterval/KnowledgeIntervalModel"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * const interval = KnowledgeInterval.decodeUnknownResult({ expiredAt: null, recordedAt: 1_000 })
 * Result.isSuccess(interval) && O.isNone(interval.success.expiredAt) // => true
 * ```
 *
 * @see {@link KnowledgeInterval.Encoded} for the `expiredAt` and `recordedAt` fields
 * @category models
 */
export class KnowledgeInterval extends S.Opaque<KnowledgeInterval, { readonly brand: unique symbol }>()(
  S.Struct(KnowledgeIntervalFields)
    .check(KnowledgeIntervalOrderCheck)
    .pipe(
      $I.annotate("KnowledgeInterval", {
        description: "Half-open transaction-time interval [recordedAt, expiredAt) with an optional open upper bound."
      })
    )
) {
  static readonly is = S.is(KnowledgeInterval)
  static readonly decodeUnknownResult = S.decodeUnknownResult(KnowledgeInterval)
}

export declare namespace KnowledgeInterval {
  /**
   * Encoded representation of {@link KnowledgeInterval}.
   *
   * @see {@link KnowledgeInterval} for the schema that checks the `expiredAt` and `recordedAt` fields
   * @category models
   */
  export interface Encoded {
    readonly expiredAt: number | null
    readonly recordedAt: number
  }
}
