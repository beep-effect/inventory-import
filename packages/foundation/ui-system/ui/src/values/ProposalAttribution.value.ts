/**
 * The source and confidence a suggestion carries, each said only when the caller gave it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { Confidence } from "./Confidence.value.ts"
import { ProposalSource } from "./ProposalSource.value.ts"

/**
 * Attribution without inventing a source or confidence.
 *
 * **Details**
 *
 * The {@link ProposalSource} and {@link Confidence} carried by a suggestion's presentation.
 *
 * @see {@link ProposalAttribution.Encoded} for the `by` and `confidence` fields
 * @category models
 */
export class ProposalAttribution extends S.Opaque<ProposalAttribution, { readonly brand: unique symbol }>()(
  S.Struct({
    by: ProposalSource.pipe(S.annotateKey({ description: "Who made the suggestion" }), S.OptionFromOptionalKey),
    confidence: Confidence.pipe(S.annotateKey({ description: "How sure its source is" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("ProposalAttribution", { description: "Attribution without inventing a source or confidence." }))
) {
  static readonly decodeResult = S.decodeResult(ProposalAttribution)
  static readonly encodeResult = S.encodeResult(ProposalAttribution)
  static readonly is = S.is(ProposalAttribution)
}
export declare namespace ProposalAttribution {
  /**
   * `ProposalAttribution` on the wire.
   *
   * @see {@link ProposalAttribution} for the schema that checks the `by` and `confidence` fields
   * @category models
   */
  export interface Encoded {
    readonly by?: ProposalSource.Encoded
    readonly confidence?: Confidence.Encoded
  }
}
