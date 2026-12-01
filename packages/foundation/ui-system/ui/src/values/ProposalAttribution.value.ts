/**
 * The source and confidence a suggestion carries, each said only when the caller gave it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ProposalSource } from "./ProposalSource.value.ts"

const Confidence = LiteralKit(["high", "medium", "low"]).annotate({
  identifier: "Confidence",
  description: "How sure the source is of its proposal."
})
declare namespace Confidence {
  /** A proposal's confidence on the wire. */
  export type Encoded = "high" | "medium" | "low"
}

/** The source and confidence carried by a suggestion's presentation. */
export class ProposalAttribution extends S.Opaque<ProposalAttribution, { readonly brand: unique symbol }>()(
  S.Struct({
    by: ProposalSource.pipe(S.annotateKey({ description: "Who made the suggestion" }), S.OptionFromOptionalKey),
    confidence: Confidence.pipe(S.annotateKey({ description: "How sure its source is" }), S.OptionFromOptionalKey)
  }).annotate({ description: "Attribution without inventing a source or confidence." })
) {}
/** `ProposalAttribution` on the wire. */
export declare namespace ProposalAttribution {
  export interface Encoded {
    readonly by?: ProposalSource.Encoded
    readonly confidence?: Confidence.Encoded
  }
}
