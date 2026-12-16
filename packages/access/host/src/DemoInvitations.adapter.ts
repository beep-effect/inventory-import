/**
 * Single-use demo admission on the application's D1 binding.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Hex from "effect/encoding/Hex"

import type { D1Database } from "@cloudflare/workers-types"
import { and, eq, isNotNull } from "drizzle-orm"

import { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { DemoTicket } from "@inventory/access-contract/Session/values/DemoTicket.value"
import type {
  DemoClaimsShape,
  DemoDeliveryShape,
  DemoInvitationsShape
} from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoEntryRefused } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import { RequestId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import { demoInvitation } from "./DemoInvitation.table.ts"
import { demoInvitationStatements } from "./internal/demoInvitationStatements.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

const overDatabase = (db: D1Database) => {
  const context = Layer.build(Drizzle.layer.pipe(Layer.provideMerge(D1.layer({ db }))))
  return <Value, Failure>(program: Effect.Effect<Value, Failure, D1 | Drizzle>) =>
    Effect.scoped(Effect.flatMap(context, (services) => Effect.provideContext(program, services)))
}

const digestAt = ({ origin, ticket }: { readonly origin: string; readonly ticket: DemoTicket }) =>
  Effect.promise(() =>
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(origin + "\n" + Redacted.value(ticket)))
  ).pipe(Effect.map((digest) => Hex.encode(new Uint8Array(digest))))

const newProof = (origin: string) =>
  Effect.gen(function* () {
    const ticket = yield* DemoTicket.decodeEffect(Hex.encode(crypto.getRandomValues(new Uint8Array(32))))
    const digest = yield* digestAt({ origin, ticket })
    return { ticket, digest }
  }).pipe(Effect.catch(() => Effect.die(Invariant.make({ message: "Generated demo proof has an invalid shape" }))))

const refuse = () => DemoEntryRefused.make({})

/**
 * Issue and spend proofs at a canonical HTTPS origin. Delivery runs after the write commits.
 *
 * @category constructors
 */
export const demoInvitations = ({
  database,
  origin,
  delivery
}: {
  readonly database: D1Database
  readonly origin: string
  readonly delivery: DemoDeliveryShape
}): DemoInvitationsShape => {
  const execute = overDatabase(database)
  const issue: DemoInvitationsShape["issue"] = ({ email, issuerId }) =>
    Effect.gen(function* () {
      const { run } = yield* D1
      const statements = yield* demoInvitationStatements
      const { ticket, digest } = yield* newProof(origin)
      const now = yield* DateTime.now
      const rows = yield* run(
        statements.issue({
          origin,
          email,
          issuerId,
          invitationId: RequestId.make(crypto.randomUUID()),
          digest,
          expiresAt: DateTime.add(now, { days: 7 })
        })
      ).pipe(writeRefused("DemoInvitations.issue"))
      if (A.isReadonlyArrayEmpty(rows)) return yield* refuse()
      yield* delivery.deliver({ to: email, ticket, firstUse: true })
    }).pipe(execute)
  const revoke: DemoInvitationsShape["revoke"] = (email) =>
    Effect.gen(function* () {
      const { run } = yield* D1
      const statements = yield* demoInvitationStatements
      const rows = yield* run(statements.revoke({ origin, email })).pipe(writeRefused("DemoInvitations.revoke"))
      if (A.isReadonlyArrayEmpty(rows)) return yield* refuse()
    }).pipe(execute)
  const request: DemoInvitationsShape["request"] = (email) =>
    Effect.gen(function* () {
      const { run } = yield* D1
      const statements = yield* demoInvitationStatements
      const { ticket, digest } = yield* newProof(origin)
      const now = yield* DateTime.now
      const rows = yield* run(
        statements.request({
          origin,
          email,
          digest,
          now,
          expiresAt: DateTime.add(now, { minutes: 10 }),
          resendAt: DateTime.add(now, { minutes: 1 })
        })
      ).pipe(writeRefused("DemoInvitations.request"))
      if (A.isReadonlyArrayNonEmpty(rows)) yield* delivery.deliver({ to: email, ticket, firstUse: false })
    }).pipe(execute)
  const redeem: DemoInvitationsShape["redeem"] = (ticket) =>
    Effect.gen(function* () {
      const statements = yield* demoInvitationStatements
      const digest = yield* digestAt({ origin, ticket })
      const now = yield* DateTime.now
      const input = { origin, digest, now, freshUserId: UserId.make(crypto.randomUUID()) }
      const [, first, returning] = yield* statements.redeem(input).pipe(writeRefused("DemoInvitations.redeem"))
      const claimed = A.head(first)
      if (O.isSome(claimed)) return { grant: claimed.value, firstUse: true }
      return yield* A.head(returning).pipe(
        O.map((grant) => ({ grant, firstUse: false })),
        Effect.fromOption,
        Effect.mapError(refuse)
      )
    }).pipe(execute)
  return { issue, revoke, request, redeem }
}

/**
 * Read a completed claim directly from the ledger for model authorization, without a delivery dependency.
 *
 * @category constructors
 */
export const demoClaims = (database: D1Database): DemoClaimsShape => {
  const execute = overDatabase(database)
  const grant: DemoClaimsShape["grant"] = (invitationId) =>
    Effect.gen(function* () {
      const rows = yield* Drizzle.query((db) =>
        db
          .select({
            invitationId: demoInvitation.invitationId,
            issuerId: demoInvitation.issuerId,
            userId: demoInvitation.userId
          })
          .from(demoInvitation)
          .where(and(eq(demoInvitation.invitationId, invitationId), isNotNull(demoInvitation.userId)))
      )
      return yield* O.match(A.head(rows), {
        onNone: () => Effect.succeed(O.none()),
        onSome: (row) => DemoGrant.decodeUnknownEffect(row).pipe(Effect.map(O.some))
      })
    }).pipe(readRefused("DemoClaims.grant"), execute)
  return { grant }
}
