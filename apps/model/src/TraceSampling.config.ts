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

const defaultRate = 1

/** A trace rate setting, including GitHub's empty string for an unset variable. */
const TraceSamplingSetting = S.Union([S.Literal(""), TraceSamplingRate]).pipe(
  S.decodeTo(
    TraceSamplingRate,
    SchemaTransformation.transform({
      decode: (rate) => (P.isNumber(rate) ? rate : defaultRate),
      encode: (rate) => rate
    })
  ),
  S.annotate({ description: "The configured trace sampling rate, defaulted when empty" })
)

/** One setting per stage, defaulting to every trace. */
export const traceSamplingRate = Config.schema(TraceSamplingSetting, "TELEMETRY_TRACE_SAMPLING_RATE").pipe(
  Config.withDefault(defaultRate)
)

export default TraceSamplingSetting
