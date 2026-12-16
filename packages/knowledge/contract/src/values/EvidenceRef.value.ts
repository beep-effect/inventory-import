/**
 * A source and its attribution at submission.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { Authorship } from "./Authorship.value.ts"
import { Digest } from "./Digest.value.ts"
import { Pointer } from "./Pointer.value.ts"

/**
 * A source and its attribution at submission.
 *
 * @see {@link EvidenceRef.Encoded} for the pointer, authorship and optional digest.
 * @category models
 */
export class EvidenceRef extends S.Opaque<EvidenceRef, { readonly brand: unique symbol }>()(
  S.Struct({
    pointer: Pointer.annotateKey({ description: "Cited location." }),
    digest: Digest.annotateKey({ description: "Hash of the cited contents when available." }).pipe(
      S.OptionFromOptionalKey
    ),
    authorship: Authorship.annotateKey({ description: "Relationship to the proposer." })
  }).pipe($I.annotate("EvidenceRef", { description: "A source and its attribution at submission." }))
) {}
export declare namespace EvidenceRef {
  /**
   * The encoded form of EvidenceRef.
   *
   * @see {@link EvidenceRef} for validating the cited location and its attribution.
   * @category models
   */
  export interface Encoded {
    readonly pointer: Pointer.Encoded
    readonly digest?: Digest.Encoded
    readonly authorship: Authorship.Encoded
  }
}
