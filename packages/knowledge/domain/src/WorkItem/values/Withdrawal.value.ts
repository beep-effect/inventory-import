/**
 * Final withdrawal retained across historical reads.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberId } from "@inventory/kernel/Ids"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import { $I } from "../../internal/identity.ts"

/**
 * Final withdrawal retained across historical reads.
 *
 * @see {@link Withdrawal.Encoded} for the revision, ruling details and timestamps.
 * @category models
 */
export class Withdrawal extends S.Opaque<Withdrawal, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: Revision.annotateKey({ description: "Head after withdrawal." }),
    at: S.DateTimeUtcFromString.annotateKey({ description: "When the item was withdrawn." }),
    ruledBy: MemberId.annotateKey({ description: "Admin who withdrew it." }),
    signedWith: KeyId.annotateKey({ description: "Credential used." }),
    openedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the review began." })
  }).pipe($I.annotate("Withdrawal", { description: "Final withdrawal retained across historical reads." }))
) {}
export declare namespace Withdrawal {
  /**
   * The encoded form of Withdrawal.
   *
   * @see {@link Withdrawal} for decoding the opening and withdrawal times.
   * @category models
   */
  export interface Encoded {
    readonly revision: Revision.Encoded
    readonly at: string
    readonly ruledBy: MemberId.Encoded
    readonly signedWith: KeyId.Encoded
    readonly openedAt: string
  }
}
