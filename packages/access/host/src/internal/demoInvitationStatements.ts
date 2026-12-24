/**
 * Conditional D1 writes for issuing, rotating and spending demo proofs.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { and, eq, exists, gt, isNull, notExists, lte, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import { D1, NoRows } from "@beep/d1/D1"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import { RequestId, UserId } from "@inventory/kernel/Ids"

import { demoInvitation } from "../DemoInvitation.table.ts"
import { demoReturn } from "../DemoReturn.table.ts"
import { organizationDeparture } from "../OrganizationDeparture.table.ts"
import { organizationWriter } from "../OrganizationWriter.table.ts"
import { user } from "../User.table.ts"
import { Redeem, liveProof, newDemoAccount, unoccupied } from "./demoAccount.ts"
import { DemoDigest } from "./demoInvitationRows.ts"
import { Writer } from "./organizationWriter.ts"

const invitation = demoInvitation
const account = alias(user, "demoAccount")

const mailbox = {
  origin: S.String.pipe(S.annotateKey({ description: "The origin of the invitation ledger" })),
  email: AccountEmail.pipe(S.annotateKey({ description: "The normalized address bound to the invitation" }))
}
const proof = {
  digest: DemoDigest.pipe(S.annotateKey({ description: "The new proof's origin-scoped digest" })),
  expiresAt: D1Instant.pipe(S.annotateKey({ description: "When the new proof expires" }))
}
const grantColumns = {
  invitationId: invitation.invitationId,
  issuerId: invitation.issuerId,
  userId: invitation.userId
}
const invitationIds = S.Array(
  S.Struct({
    invitationId: RequestId.pipe(S.annotateKey({ description: "The invitation the statement changed" }))
  })
)
const grants = S.Array(DemoGrant)

const eligible = ({
  db,
  now,
  ledger
}: {
  readonly db: DrizzleBuilders
  readonly now: string
  readonly ledger: typeof invitation | typeof demoReturn
}) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(account)
      .where(
        and(
          eq(account.id, ledger.userId),
          eq(account.email, ledger.email),
          eq(account.emailVerified, 1),
          or(isNull(account.role), eq(account.role, "user")),
          or(isNull(account.banned), eq(account.banned, 0), lte(account.banExpires, now))
        )
      )
  )

const stillOpen = (db: DrizzleBuilders) =>
  notExists(
    db
      .select({ one: sql`1` })
      .from(organizationDeparture)
      .where(eq(organizationDeparture.organizationId, sql`'org_demo_' || ${invitation.invitationId}`))
  )

/**
 * Builds statements for the {@link demoInvitation} ledger on the same {@link D1} binding that
 * {@link newDemoAccount} uses in the account and claim batch.
 *
 * @category constructors
 */
export const demoInvitationStatements = Effect.gen(function* () {
  const { batch } = yield* D1
  const issue = yield* Drizzle.statement({
    Request: S.Struct({
      ...mailbox,
      ...proof,
      invitationId: RequestId.pipe(S.annotateKey({ description: "The identifier of the new invitation" })),
      issuerId: UserId.pipe(S.annotateKey({ description: "The authenticated operator issuing the invitation" }))
    }),
    Result: invitationIds,
    build: ({ db, request }) =>
      db
        .insert(invitation)
        .select(
          db
            .select({
              invitationId: sql`${request.invitationId}`.as("invitationId"),
              origin: sql`${request.origin}`.as("origin"),
              email: sql`${request.email}`.as("email"),
              issuerId: sql`${request.issuerId}`.as("issuerId"),
              digest: sql`${request.digest}`.as("digest"),
              expiresAt: sql`${request.expiresAt}`.as("expiresAt")
            })
            .from(sql`(SELECT 1)`)
            .where(unoccupied({ db, email: request.email }))
        )
        .onConflictDoUpdate({
          target: [invitation.origin, invitation.email],
          set: {
            invitationId: request.invitationId,
            issuerId: request.issuerId,
            digest: request.digest,
            expiresAt: request.expiresAt
          },
          setWhere: isNull(invitation.userId)
        })
        .returning({ invitationId: invitation.invitationId })
  })

  const revoke = yield* Drizzle.statement({
    Request: S.Struct(mailbox),
    Result: invitationIds,
    build: ({ db, request: { origin, email } }) =>
      db
        .delete(invitation)
        .where(and(eq(invitation.origin, origin), eq(invitation.email, email), isNull(invitation.userId)))
        .returning({ invitationId: invitation.invitationId })
  })

  const requestFields = {
    ...mailbox,
    ...proof,
    now: D1Instant.pipe(S.annotateKey({ description: "When the return link was requested" })),
    resendAt: D1Instant.pipe(S.annotateKey({ description: "The end of the new mail cooldown" }))
  }
  const request = yield* Drizzle.statement({
    Request: S.Struct(requestFields),
    Result: invitationIds,
    build: ({ db, request: { origin, email, now, digest, expiresAt, resendAt } }) =>
      db
        .update(invitation)
        .set({ digest, expiresAt, resendAt })
        .where(
          and(
            eq(invitation.origin, origin),
            eq(invitation.email, email),
            stillOpen(db),
            eligible({ db, now, ledger: invitation }),
            or(isNull(invitation.resendAt), lte(invitation.resendAt, now))
          )
        )
        .returning({ invitationId: invitation.invitationId })
  })

  const accounts = S.Array(S.Struct({ userId: UserId }))
  const requestAccount = yield* Drizzle.statement({
    Request: S.Struct(requestFields),
    Result: accounts,
    build: ({ db, request: { origin, email, now, digest, expiresAt, resendAt } }) =>
      db
        .update(demoReturn)
        .set({ digest, expiresAt, resendAt })
        .where(
          and(
            eq(demoReturn.origin, origin),
            eq(demoReturn.email, email),
            eligible({ db, now, ledger: demoReturn }),
            or(isNull(demoReturn.resendAt), lte(demoReturn.resendAt, now))
          )
        )
        .returning({ userId: demoReturn.userId })
  })
  const redeemAccount = yield* Drizzle.statement({
    Request: S.Struct({ origin: mailbox.origin, digest: proof.digest, now: D1Instant }),
    Result: accounts,
    build: ({ db, request: { origin, digest, now } }) =>
      db
        .update(demoReturn)
        .set({ digest: null, expiresAt: null })
        .where(
          and(
            eq(demoReturn.origin, origin),
            eq(demoReturn.digest, digest),
            gt(demoReturn.expiresAt, now),
            eligible({ db, now, ledger: demoReturn })
          )
        )
        .returning({ userId: demoReturn.userId })
  })
  const admit = yield* Drizzle.statement({
    Request: S.Struct({ grant: DemoGrant, writer: Writer, origin: mailbox.origin }),
    Result: S.Array(S.Struct({ ticket: S.NonEmptyString })),
    build: ({ db, request: { grant, writer, origin } }) =>
      db
        .insert(organizationWriter)
        .select(
          db
            .select({
              organizationId: sql<string>`${writer.organizationId}`.as("organizationId"),
              ticket: sql<string>`${writer.ticket}`.as("ticket"),
              admittedAt: sql<number>`unixepoch()`.as("admittedAt"),
              stream: sql<string>`''`.as("stream")
            })
            .from(invitation)
            .where(
              and(
                eq(invitation.invitationId, grant.invitationId),
                eq(invitation.issuerId, grant.issuerId),
                eq(invitation.userId, grant.userId),
                eq(invitation.origin, origin),
                stillOpen(db)
              )
            )
        )
        .returning({ ticket: organizationWriter.ticket })
  })
  const leave = yield* Drizzle.statement({
    Request: Writer,
    Result: NoRows,
    build: ({ db, request: writer }) =>
      db
        .delete(organizationWriter)
        .where(
          and(
            eq(organizationWriter.organizationId, writer.organizationId),
            eq(organizationWriter.ticket, writer.ticket)
          )
        )
  })

  const createUser = yield* newDemoAccount

  // The previous statement ran on this connection in the same batch. Only its inserted user can complete a first
  // claim. A first claim clears the proof here, so the returning statement cannot spend it again.
  const complete = yield* Drizzle.statement({
    Request: Redeem,
    Result: grants,
    build: ({ db, request }) =>
      db
        .update(invitation)
        .set({ userId: request.freshUserId, digest: null, expiresAt: null })
        .where(and(liveProof(request), isNull(invitation.userId), sql`changes() = 1`))
        .returning(grantColumns)
  })

  const reopen = yield* Drizzle.statement({
    Request: Redeem,
    Result: grants,
    build: ({ db, request }) =>
      db
        .update(invitation)
        .set({ digest: null, expiresAt: null })
        .where(and(liveProof(request), stillOpen(db), eligible({ db, now: request.now, ledger: invitation })))
        .returning(grantColumns)
  })

  const redeem = (input: Parameters<typeof Redeem.make>[0]) => {
    const redemption = Redeem.make(input)
    return batch([createUser(redemption), complete(redemption), reopen(redemption)])
  }

  return { issue, revoke, request, requestAccount, redeemAccount, admit, leave, redeem }
})
