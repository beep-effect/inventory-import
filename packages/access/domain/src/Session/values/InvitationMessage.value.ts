/**
 * An organization invitation on its way to a mailbox. The address and the invitation id are redacted once decoded.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"

import { $I } from "../../internal/identity.ts"

/**
 * One invitation on its way to a mailbox
 *
 * @category models
 */
export class InvitationMessage extends S.Opaque<InvitationMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    to: AccountEmail.pipe(S.annotateKey({ description: "The address the invitation is sent to" })),
    organization: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The organization the invitation asks the person to join" })
    ),
    invitationId: S.RedactedFromValue(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The invitation id, redacted once decoded" })
    )
  }).pipe($I.annotate("InvitationMessage", { description: "One invitation on its way to a mailbox" }))
) {}

/**
 * One invitation on its way to a mailbox
 *
 * @category models
 */
export declare namespace InvitationMessage {
  /**
   * The invitation as carried on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly to: AccountEmail.Encoded
    readonly organization: string
    readonly invitationId: string
  }
}
