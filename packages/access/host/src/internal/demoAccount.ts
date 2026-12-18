/**
 * A first claim can only insert a new account. Execute {@link newDemoAccount} in the proof redemption batch.
 * decision: the-first-demo-claim-and-account-commit-together
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { and, eq, gt, isNull, notExists, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import { NoRows } from "@beep/d1/D1"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { UserId } from "@inventory/kernel/Ids"

import { demoInvitation as invitation } from "../DemoInvitation.table.ts"
import { user } from "../User.table.ts"
import { DemoDigest } from "./demoInvitationRows.ts"
import { $I } from "./identity.ts"

const account = alias(user, "existingAccount")

/**
 * An occupied address remains with its original {@link user} account even if sign-up raced the invitation.
 *
 * @category constructors
 */
export const unoccupied = (input: { readonly db: DrizzleBuilders; readonly email: string | typeof invitation.email }) =>
  notExists(
    input.db
      .select({ one: sql`1` })
      .from(account)
      .where(eq(sql`lower(${account.email})`, input.email))
  )

/**
 * The proof on the {@link invitation} must still belong to the issuing site and be live at redemption.
 *
 * @category constructors
 */
export const liveProof = ({
  origin,
  digest,
  now
}: {
  readonly origin: string
  readonly digest: DemoDigest.Encoded
  readonly now: D1Instant.Encoded
}) => and(eq(invitation.origin, origin), eq(invitation.digest, digest), gt(invitation.expiresAt, now))

/**
 * A proof redemption and the new user id reserved for a first claim
 *
 * @see {@link Redeem.Encoded} for the values bound to the first account insert.
 * @category models
 */
export class Redeem extends S.Opaque<Redeem, { readonly brand: unique symbol }>()(
  S.Struct({
    origin: S.String.pipe(S.annotateKey({ description: "The canonical issuing origin" })),
    digest: DemoDigest.pipe(S.annotateKey({ description: "The digest of the emailed proof" })),
    now: D1Instant.pipe(S.annotateKey({ description: "The time the link was used" })),
    freshUserId: UserId.pipe(S.annotateKey({ description: "The new account id if this is the first use" }))
  }).pipe($I.annotate("Redeem", { description: "A proof redemption and the new user id reserved for a first claim" }))
) {}

export declare namespace Redeem {
  /**
   * The statement input after encoding.
   *
   * @see {@link Redeem} for the schema that checks the proof digest, timestamp and reserved account ID.
   * @category models
   */
  export interface Encoded {
    readonly origin: string
    readonly digest: DemoDigest.Encoded
    readonly now: D1Instant.Encoded
    readonly freshUserId: UserId.Encoded
  }
}

/**
 * Insert a {@link user} for a {@link Redeem} request only if {@link liveProof} matches an unclaimed invitation and
 * {@link unoccupied} confirms the address is free.
 *
 * @category constructors
 */
export const newDemoAccount = Drizzle.statement({
  Request: Redeem,
  Result: NoRows,
  build: ({ db, request }) =>
    db.insert(user).select(
      db
        .select({
          id: sql`${request.freshUserId}`.as("id"),
          name: sql`'Demo reviewer'`.as("name"),
          email: invitation.email,
          emailVerified: sql`1`.as("emailVerified"),
          createdAt: sql`${request.now}`.as("createdAt"),
          updatedAt: sql`${request.now}`.as("updatedAt"),
          role: sql`'user'`.as("role")
        })
        .from(invitation)
        .where(and(liveProof(request), isNull(invitation.userId), unoccupied({ db, email: invitation.email })))
    )
})
