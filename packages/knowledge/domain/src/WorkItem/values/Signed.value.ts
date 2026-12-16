/**
 * The credential and digest verified for a particular ruling.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"

import { $I } from "../../internal/identity.ts"

/**
 * The credential and digest verified for a particular ruling.
 *
 * @see {@link Signed.Encoded} for the key identifier and signed digest.
 * @category models
 */
export class Signed extends S.Opaque<Signed, { readonly brand: unique symbol }>()(
  S.Struct({
    keyId: KeyId.annotateKey({ description: "Signing credential." }),
    digest: Digest.annotateKey({ description: "Ruling digest covered by the assertion." })
  }).pipe($I.annotate("Signed", { description: "The credential and digest verified for a particular ruling." }))
) {}
export declare namespace Signed {
  /**
   * The encoded form of Signed.
   *
   * @see {@link Signed} for checking the key identifier and digest format.
   * @category models
   */
  export interface Encoded {
    readonly keyId: KeyId.Encoded
    readonly digest: Digest.Encoded
  }
}
