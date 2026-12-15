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
   * @category models
   */
  export interface Encoded {
    readonly validAt: string
    readonly knownAt: string
  }
}
