/**
 * Single-use demo admission on the application's D1 binding.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Hex from "effect/encoding/Hex"

import type { D1Database } from "@cloudflare/workers-types"
import { and, eq, isNotNull } from "drizzle-orm"

import { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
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
import { Writer, boundedWrite, releaseWriter } from "./internal/organizationWriter.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

const overDatabase = (db: D1Database) => {
  const context = Layer.build(Drizzle.layer.pipe(Layer.provideMerge(D1.layer({ db }))))
  return <Value, Failure>(program: Effect.Effect<Value, Failure, D1 | Drizzle>) =>
    context.pipe(
      Effect.flatMap((services) => Effect.provideContext(program, services)),
      Effect.scoped
    )
}

const digestAt = ({ origin, ticket }: { readonly origin: string; readonly ticket: DemoTicket }) =>
  Effect.promise(() =>
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(origin + "\n" + Redacted.value(ticket)))
  ).pipe(Effect.map((digest) => Hex.encode(new Uint8Array(digest))))

const newProof = Effect.fn("newProof")(
  function* (
    origin: string
  ): Effect.fn.Return<{ readonly ticket: DemoTicket; readonly digest: string }, S.SchemaError> {
    const ticket = yield* DemoTicket.decodeEffect(Hex.encode(SecureRandom.randomBytesUnsafe(32)))
    const digest = yield* digestAt({ origin, ticket })
    return { ticket, digest }
  },
  Effect.catch(() => Effect.die(Invariant.make({ message: "Generated demo proof has an invalid shape" })))
)

const refuse = () => DemoEntryRefused.make({})

/**
 * Implement {@link DemoInvitationsShape} to issue and spend proofs at a canonical HTTPS origin. Delivery through
 * {@link DemoDeliveryShape} runs after the write commits.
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
  const issue: DemoInvitationsShape["issue"] = Effect.fn("DemoInvitations.issue")(function* ({
    email,
    issuerId
  }: Parameters<DemoInvitationsShape["issue"]>[0]): Effect.fn.Return<
    void,
    Effect.Error<ReturnType<DemoInvitationsShape["issue"]>>,
    D1 | Drizzle
  > {
    const { run } = yield* D1
    const statements = yield* demoInvitationStatements
    const { ticket, digest } = yield* newProof(origin)
    const now = yield* DateTime.now
    const rows = yield* run(
      statements.issue({
        origin,
        email,
        issuerId,
        invitationId: RequestId.make(SecureRandom.uuidV4Unsafe()),
        digest,
        expiresAt: DateTime.add(now, { days: 7 })
      })
    ).pipe(writeRefused("DemoInvitations.issue"))
    if (A.isReadonlyArrayEmpty(rows)) return yield* refuse()
    yield* delivery.deliver({ to: email, ticket, firstUse: true })
  }, execute)
  const revoke: DemoInvitationsShape["revoke"] = Effect.fn("DemoInvitations.revoke")(function* (
    email: Parameters<DemoInvitationsShape["revoke"]>[0]
  ): Effect.fn.Return<void, Effect.Error<ReturnType<DemoInvitationsShape["revoke"]>>, D1 | Drizzle> {
    const { run } = yield* D1
    const statements = yield* demoInvitationStatements
    const rows = yield* run(statements.revoke({ origin, email })).pipe(writeRefused("DemoInvitations.revoke"))
    if (A.isReadonlyArrayEmpty(rows)) return yield* refuse()
  }, execute)
  const request: DemoInvitationsShape["request"] = Effect.fn("DemoInvitations.request")(function* (
    email: Parameters<DemoInvitationsShape["request"]>[0]
  ): Effect.fn.Return<void, Effect.Error<ReturnType<DemoInvitationsShape["request"]>>, D1 | Drizzle> {
    const { batch } = yield* D1
    const statements = yield* demoInvitationStatements
    const { ticket, digest } = yield* newProof(origin)
    const now = yield* DateTime.now
    const input = {
      origin,
      email,
      digest,
      now,
      expiresAt: DateTime.add(now, { minutes: 10 }),
      resendAt: DateTime.add(now, { minutes: 1 })
    }
    const [live, retired] = yield* batch([statements.request(input), statements.requestAccount(input)]).pipe(
      writeRefused("DemoInvitations.request")
    )
    if (A.isReadonlyArrayNonEmpty(live) || A.isReadonlyArrayNonEmpty(retired))
      yield* delivery.deliver({ to: email, ticket, firstUse: false })
  }, execute)
  const redeemAccount: DemoInvitationsShape["redeemAccount"] = Effect.fn("DemoInvitations.redeemAccount")(function* (
    ticket: Parameters<DemoInvitationsShape["redeemAccount"]>[0]
  ): Effect.fn.Return<O.Option<UserId>, Effect.Error<ReturnType<DemoInvitationsShape["redeemAccount"]>>, D1 | Drizzle> {
    const { run } = yield* D1
    const statements = yield* demoInvitationStatements
    const digest = yield* digestAt({ origin, ticket })
    const now = yield* DateTime.now
    const rows = yield* run(statements.redeemAccount({ origin, digest, now })).pipe(
      writeRefused("DemoInvitations.redeemAccount")
    )
    return O.map(A.head(rows), (row) => row.userId)
  }, execute)
  const redeem: DemoInvitationsShape["redeem"] = Effect.fn("DemoInvitations.redeem")(function* (
    ticket: Parameters<DemoInvitationsShape["redeem"]>[0]
  ): Effect.fn.Return<
    Effect.Success<ReturnType<DemoInvitationsShape["redeem"]>>,
    Effect.Error<ReturnType<DemoInvitationsShape["redeem"]>>,
    D1 | Drizzle
  > {
    const statements = yield* demoInvitationStatements
    const digest = yield* digestAt({ origin, ticket })
    const now = yield* DateTime.now
    const input = { origin, digest, now, freshUserId: UserId.make(SecureRandom.uuidV4Unsafe()) }
    const [, first, returning] = yield* statements.redeem(input).pipe(writeRefused("DemoInvitations.redeem"))
    const claimed = A.head(first)
    if (O.isSome(claimed)) return { grant: claimed.value, firstUse: true }
    return yield* A.head(returning).pipe(
      O.map((grant) => ({ grant, firstUse: false })),
      Effect.fromOption,
      Effect.mapError(refuse)
    )
  }, execute)
  const withWorkspace: DemoInvitationsShape["withWorkspace"] = ({ grant, run: open }) =>
    execute(
      Effect.gen(function* () {
        const { run } = yield* D1
        const { admit, leave } = yield* demoInvitationStatements
        const writer = Writer.make({
          organizationId: DemoGrant.workspace(grant).organizationId,
          ticket: SecureRandom.uuidV4Unsafe()
        })
        const claim = run(admit({ origin, grant, writer })).pipe(
          writeRefused("DemoInvitations.admit"),
          Effect.filterOrFail(A.isReadonlyArrayNonEmpty, refuse)
        )
        return yield* Effect.acquireUseRelease(
          claim,
          () => open.pipe(Effect.result, boundedWrite),
          (_, exit) =>
            Exit.isSuccess(exit)
              ? run(leave(writer)).pipe(writeRefused("DemoInvitations.leave"), releaseWriter)
              : Effect.void
        ).pipe(Effect.flatMap(Effect.fromResult))
      })
    )
  return { issue, revoke, request, redeemAccount, withWorkspace, redeem }
}

/**
 * Implement {@link DemoClaimsShape} for model authorization by reading a completed claim from
 * {@link demoInvitation} as a {@link DemoGrant}. Only {@link demoInvitations} needs a delivery service.
 *
 * @category constructors
 */
export const demoClaims = (database: D1Database): DemoClaimsShape => {
  const execute = overDatabase(database)
  const grant: DemoClaimsShape["grant"] = Effect.fn("DemoClaims.grant")(
    function* (invitationId: RequestId): Effect.fn.Return<O.Option<DemoGrant>, D1Error | S.SchemaError, Drizzle> {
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
        onNone: () => Effect.succeedNone,
        onSome: (row) => DemoGrant.decodeUnknownEffect(row).pipe(Effect.asSome)
      })
    },
    readRefused("DemoClaims.grant"),
    execute
  )
  return { grant }
}
