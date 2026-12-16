/**
 * The encoded columns of the site's demo admission ledger.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"

import { D1Instant } from "@beep/d1/D1Instant"
import { columnChecks, encodedRules } from "@beep/d1/ViolationRules"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { RequestId, UserId } from "@inventory/kernel/Ids"

import { $I } from "./identity.ts"

/**
 * A SHA-256 digest of the origin and secret proof, encoded in lowercase hex.
 *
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
 * Derives the ledger's column checks from its stored row schema.
 *
 * @category constructors
 */
export const demoInvitationChecks = (columns: R.ReadonlyRecord<string, AnySQLiteColumn>) =>
  columnChecks(
    A.map(
      encodedRules({ table: "demoInvitation", columns: R.values(columns), row: DemoInvitationRow }),
      Result.getOrThrow
    )
  )
