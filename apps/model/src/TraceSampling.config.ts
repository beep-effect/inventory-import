/**
 * The stage's trace sampling rate, read by the deploy and bound to the site Worker.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/** The fraction of new request traces a stage sends. */
const TraceSamplingRate = S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 })).annotate({
  description: "The fraction of new request traces selected for export, from zero to one."
})

const defaultRate = 1

/** A trace rate setting, including GitHub's empty string for an unset variable. */
export const TraceSamplingSetting = S.Union([S.Literal(""), TraceSamplingRate]).pipe(
  S.decodeTo(
    TraceSamplingRate,
    SchemaTransformation.transform({
      decode: (rate) => (P.isNumber(rate) ? rate : defaultRate),
      encode: (rate) => rate
    })
  ),
  $I.annotate("TraceSamplingSetting", { description: "The configured trace sampling rate, defaulted when empty" }),
  withStatics((schema) => ({
    initial: defaultRate,
    Decoded: S.toType(schema).pipe(withStatics((decoded) => ({ decodeEffect: S.decodeEffect(decoded) })))
  }))
)

/** The configured fraction after applying the default. */
export type TraceSamplingSetting = typeof TraceSamplingSetting.Type

/** The configured fraction or the empty setting on the wire. */
export declare namespace TraceSamplingSetting {
  export type Encoded = "" | number
}

/** One setting per stage, defaulting to every trace. */
export const traceSamplingRate = Config.schema(TraceSamplingSetting, "TELEMETRY_TRACE_SAMPLING_RATE").pipe(
  Config.withDefault(TraceSamplingSetting.initial)
)
