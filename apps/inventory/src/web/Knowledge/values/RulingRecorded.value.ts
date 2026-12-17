/**
 * What a ruling route answers once the ruling is recorded.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import { $I } from "../../../internal/identity.ts"

/**
 * A recorded ruling: the publication head after it.
 *
 * @see {@link RulingRecorded.Encoded} for the answer a recorded ruling sends.
 * @category models
 */
export class RulingRecorded extends S.Opaque<RulingRecorded, { readonly brand: unique symbol }>()(
  S.Struct({
    head: Revision.annotateKey({ description: "Publication head after the ruling." })
  }).pipe($I.annotate("RulingRecorded", { description: "A recorded ruling: the publication head after it." }))
) {}

export declare namespace RulingRecorded {
  /**
   * A recorded ruling as the route's JSON body gives it.
   *
   * @see {@link RulingRecorded} for the schema that reads the revision the ruling recorded.
   * @category models
   */
  export interface Encoded {
    readonly head: Revision.Encoded
  }
}
