/**
 * The encoded columns of the site's demo admission ledger.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { D1Instant } from "@beep/d1/D1Instant"
import { checksForRow } from "@beep/d1/ViolationRules"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { RequestId, UserId } from "@inventory/kernel/Ids"

import { $I } from "./identity.ts"

/**
 * An origin-scoped demo link digest
 *
 * @see {@link DemoDigest.Encoded} for the hexadecimal digest stored with the invitation.
 * @category models
 */
export const DemoDigest = S.String.check(S.isPattern(/^[0-9a-f]{64}$/)).pipe(
  $I.annotate("DemoDigest", { description: "An origin-scoped demo link digest" })
)

export type DemoDigest = typeof DemoDigest.Type

export declare namespace DemoDigest {
  /**
   * A SHA-256 digest in lowercase hex as stored in D1.
   *
   * @see {@link DemoDigest} for the schema that checks the length and lowercase hexadecimal alphabet of the digest.
   * @category models
   */
  export type Encoded = string
}

class DemoInvitationRow extends S.Opaque<DemoInvitationRow, { readonly brand: unique symbol }>()(
  S.Struct({
    invitationId: RequestId.pipe(S.annotateKey({ description: "The permanent founding key once claimed" })),
    origin: S.String.pipe(S.annotateKey({ description: "The canonical HTTPS origin that issues the link" })),
    email: AccountEmail.pipe(S.annotateKey({ description: "The normalized mailbox authorized by the invitation" })),
    issuerId: UserId.pipe(S.annotateKey({ description: "The authenticated operator who issued the invitation" })),
    userId: UserId.pipe(
      S.annotateKey({ description: "The fresh account that claimed the invitation, or none before first use" }),
      S.OptionFromNullOr
    ),
    digest: DemoDigest.pipe(
      S.annotateKey({ description: "The current unspent proof's digest, or none" }),
      S.OptionFromNullOr
    ),
    expiresAt: D1Instant.pipe(
      S.annotateKey({ description: "When the current proof expires, or none" }),
      S.OptionFromNullOr
    ),
    resendAt: D1Instant.pipe(
      S.annotateKey({ description: "When the next returning link may be sent, or none before the first request" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("DemoInvitationRow", { description: "One site-scoped invitation and its current proof" }))
) {}

/**
 * Uses {@link checksForRow} to derive the ledger's column checks from its stored row schema.
 *
 * @category constructors
 */
export const demoInvitationChecks = checksForRow({ table: "demoInvitation", row: DemoInvitationRow })

/**
 * The account's remaining email sign-in entitlement. It never holds an issuer or founding key.
 *
 * @category constructors
 */
export const demoReturnChecks = checksForRow({
  table: "demoReturn",
  row: S.Struct({
    origin: DemoInvitationRow.fields.origin,
    email: DemoInvitationRow.fields.email,
    userId: UserId.pipe(S.annotateKey({ description: "The verified sign-in account" })),
    digest: DemoInvitationRow.fields.digest,
    expiresAt: DemoInvitationRow.fields.expiresAt,
    resendAt: DemoInvitationRow.fields.resendAt
  }).pipe($I.annotate("DemoReturnRow", { description: "Account-only email sign-in after departure" }))
})
