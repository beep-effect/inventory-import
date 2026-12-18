/**
 * One ruling a reviewer may sign: the command id it is kept under and the digest the passkey signs.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { Digest } from "./Digest.value.ts"

/**
 * One ruling a reviewer may sign: the command id it is kept under and the digest the passkey signs.
 *
 * **Details**
 *
 * The digest is the ruling digest of `{ organizationId, proposalId, proposalDigest, head, ruling, commandId }`, so the
 * page sends `commandId` back unchanged with the assertion whose challenge is `digest`.
 *
 * @see {@link RulingToSign.Encoded} for the ruling on the wire.
 * @category models
 */
export class RulingToSign extends S.Opaque<RulingToSign, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: S.NonEmptyString.annotateKey({ description: "The id the ruling is kept under." }),
    digest: Digest.annotateKey({ description: "The ruling digest the passkey signs." })
  }).pipe(
    $I.annotate("RulingToSign", {
      description: "One ruling a reviewer may sign: the command id it is kept under and the digest the passkey signs."
    })
  )
) {}
export declare namespace RulingToSign {
  /**
   * The encoded form of RulingToSign.
   *
   * @see {@link RulingToSign} for what the digest binds.
   * @category models
   */
  export interface Encoded {
    readonly commandId: string
    readonly digest: Digest.Encoded
  }
}
