/**
 * The stage's trace sampling rate, read by the deploy and bound to the site Worker.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

/** The fraction of new request traces a stage sends. */
const TraceSamplingRate = S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 })).annotate({
  description: "The fraction of new request traces selected for export, from zero to one."
})

/** One setting per stage. GitHub supplies an empty string for an unset variable. */
export const traceSamplingRate = Config.schema(
  S.Union([S.Literal(""), TraceSamplingRate]).pipe(
    S.decodeTo(
      S.Finite,
      SchemaTransformation.transform({
        decode: (rate) => (P.isNumber(rate) ? rate : 1),
        encode: (rate) => rate
      })
    )
  ),
  "TELEMETRY_TRACE_SAMPLING_RATE"
).pipe(Config.withDefault(1))
