/**
 * Cutoffs for counting steps by answer.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Cutoffs for counting steps by answer.
 *
 * @see {@link GetPulseInput.Encoded} for the two timestamps for a pulse query.
 * @category models
 */
export class GetPulseInput extends S.Opaque<GetPulseInput, { readonly brand: unique symbol }>()(
  S.Struct({
    validAt: S.DateTimeUtcFromString.annotateKey({ description: "Time the question concerns." }),
    knownAt: S.DateTimeUtcFromString.annotateKey({ description: "Latest admissible recording time." })
  }).pipe($I.annotate("GetPulseInput", { description: "Cutoffs for counting steps by answer." }))
) {}
export declare namespace GetPulseInput {
  /**
   * The encoded form of GetPulseInput.
   *
   * @see {@link GetPulseInput} for reading valid time and knowledge time as UTC instants.
   * @category models
   */
  export interface Encoded {
    readonly validAt: string
    readonly knownAt: string
  }
}
