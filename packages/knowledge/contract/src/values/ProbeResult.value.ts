/**
 * A dependency check observed at a particular time.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { Probe } from "./Probe.value.ts"
import { ProbeAnswer } from "./ProbeAnswer.value.ts"

/**
 * A dependency check observed at a particular time.
 *
 * @see {@link ProbeResult.Encoded} for the probe, answer and observation time.
 * @category models
 */
export class ProbeResult extends S.Opaque<ProbeResult, { readonly brand: unique symbol }>()(
  S.Struct({
    probe: Probe.annotateKey({ description: "Condition checked." }),
    answer: ProbeAnswer.annotateKey({ description: "Outcome of the check." }),
    at: S.DateTimeUtcFromString.annotateKey({ description: "When the check ran." })
  }).pipe($I.annotate("ProbeResult", { description: "A dependency check observed at a particular time." }))
) {}
export declare namespace ProbeResult {
  /**
   * The encoded form of ProbeResult.
   *
   * @see {@link ProbeResult} for validating the answer and decoding the observation time.
   * @category models
   */
  export interface Encoded {
    readonly probe: Probe.Encoded
    readonly answer: ProbeAnswer.Encoded
    readonly at: string
  }
}
