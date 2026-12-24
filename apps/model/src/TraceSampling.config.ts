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

/**
 * The configured trace sampling rate, defaulted when empty
 *
 * **Details**
 *
 * A trace rate setting, including GitHub's empty string for an unset variable.
 *
 * @see {@link TraceSamplingSetting.Encoded} for the `"" | number` input
 * @category models
 */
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

export type TraceSamplingSetting = typeof TraceSamplingSetting.Type

export declare namespace TraceSamplingSetting {
  /**
   * The wire setting accepts a fraction or an empty string, which selects the default.
   *
   * @see {@link TraceSamplingSetting} for the schema that checks the `"" | number` input
   * @category models
   */
  export type Encoded = "" | number
}

/**
 * One setting per stage, defaulting to every trace.
 *
 * @category constants
 */
export const traceSamplingRate = Config.schema(TraceSamplingSetting, "TELEMETRY_TRACE_SAMPLING_RATE").pipe(
  Config.withDefault(TraceSamplingSetting.initial)
)
