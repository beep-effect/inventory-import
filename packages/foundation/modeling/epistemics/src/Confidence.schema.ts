/**
 * The reported unit-interval scalar that epistemic measurements carry.
 *
 * **Details**
 *
 * A confidence is only a reported value: it claims no calibration, which is a separate fact.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ActivityPin } from "@beep/jsonc/ActivityStart"
import { UnitInterval } from "@beep/schema/UnitInterval"

import { $I } from "./internal/identity.ts"

/**
 * Reported confidence in [0, 1]; calibration is a separate fact.
 *
 * **Example** (Reading a reported zero)
 *
 * ```ts
 * import { Confidence } from "@beep/epistemics/Confidence"
 *
 * Confidence.make(0) // => 0
 * ```
 *
 * @see {@link Confidence.Encoded} for the confidence supplied as a number
 * @category models
 */
export const Confidence = UnitInterval.pipe(
  $I.annotate("Confidence", { description: "Reported confidence in [0, 1]; calibration is a separate fact." })
)

export type Confidence = typeof Confidence.Type

export declare namespace Confidence {
  /**
   * Encoded representation of {@link Confidence}.
   *
   * @see {@link Confidence} for the schema that checks the confidence supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Reported unit-interval value with method and optional producer attribution.
 *
 * **Details**
 *
 * The report implies no calibration: `method` names how the value was produced, and `producer` names the activity
 * that reported it, when it is known.
 *
 * **Example** (Keeping a legacy report)
 *
 * ```ts
 * import { Confidence, ReportedConfidence } from "@beep/epistemics/Confidence"
 * import * as O from "effect/Option"
 *
 * const report = ReportedConfidence.make({ value: Confidence.make(0), method: "legacy-reported", producer: O.none() })
 * report.value // => 0
 * ```
 *
 * @see {@link ReportedConfidence.Encoded} for fields such as `_tag` and `value`
 * @category models
 */
export class ReportedConfidence extends S.Opaque<ReportedConfidence, { readonly brand: unique symbol }>()(
  S.TaggedStruct("ReportedConfidence", {
    value: Confidence.pipe(S.annotateKey({ description: "The reported value." })),
    method: S.NonEmptyString.pipe(S.annotateKey({ description: "How the value was produced." })),
    producer: ActivityPin.pipe(
      S.annotateKey({ description: "The activity that reported the value, when it is known." }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("ReportedConfidence", {
      description: "Reported unit-interval value with method and optional producer attribution."
    })
  )
) {}

export declare namespace ReportedConfidence {
  /**
   * Encoded representation of {@link ReportedConfidence}.
   *
   * @see {@link ReportedConfidence} for the schema that checks fields such as `_tag` and `value`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ReportedConfidence"
    readonly value: Confidence.Encoded
    readonly method: string
    readonly producer?: ActivityPin.Encoded
  }
}
