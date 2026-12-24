/**
 * Reads the founder's account before the site sends a founding to the model.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import { BetterAuth } from "@beep/better-auth/BetterAuth"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { OrganizationName } from "@inventory/access-domain/Organization/values/OrganizationName.value"
import { ReservedTestAccounts, reservedFirstAdmin } from "@inventory/access-host/TestAccounts"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageUnreachable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * A stored organization and the ids of its earliest eligible admin
 *
 * @see {@link StoredFounding.Encoded} for the roster row it is read from.
 *
 * @category models
 */
export class StoredFounding extends S.Opaque<StoredFounding, { readonly brand: unique symbol }>()(
  S.Struct({
    name: OrganizationName.pipe(S.annotateKey({ description: "The stored organization's name" })),
    memberId: S.OptionFromNullOr(MemberId).pipe(
      S.annotateKey({ description: "The eligible admin's stored member id" })
    ),
    userId: S.OptionFromNullOr(UserId).pipe(S.annotateKey({ description: "The account linked to the eligible admin" }))
  }).pipe(
    $I.annotate("StoredFounding", { description: "A stored organization and the ids of its earliest eligible admin" })
  )
) {}

export declare namespace StoredFounding {
  /**
   * The row read from the D1 roster.
   *
   * @see {@link StoredFounding} for the organization and admin ids it decodes to.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: OrganizationName.Encoded
    readonly memberId: MemberId.Encoded | null
    readonly userId: UserId.Encoded | null
  }
}

/**
 * Checks that Better Auth knows the account and the D1 member roster can reference it.
 *
 * @category services
 */
export interface FoundingAccountsShape {
  /** The stored organization, with admin ids absent when nobody is eligible. */
  readonly storedFounding: (
    organizationId: OrganizationId
  ) => Effect.Effect<O.Option<StoredFounding>, StorageUnavailable>
  readonly canFound: (id: UserId) => Effect.Effect<boolean, StorageUnavailable>
}

/**
 * The account check for a founding, before it is recorded.
 *
 * @category services
 */
export class FoundingAccounts extends Context.Service<FoundingAccounts, FoundingAccountsShape>()(
  $I.id("FoundingAccounts")
) {
  /** Reads the auth store and the roster's D1 foreign-key target, which can be on different stores. */
  static readonly layer = Layer.effect(
    FoundingAccounts,
    Effect.gen(function* () {
      const { adapter } = yield* BetterAuth
      const sql = yield* SqlClient.SqlClient
      const rosterAccount = SqlSchema.findOneOption({
        Request: UserId,
        Result: S.Struct({ id: UserId }),
        execute: (id) => sql`SELECT id FROM "user" WHERE id = ${id} LIMIT 1`
      })
      const reservations = yield* ReservedTestAccounts
      const rosterFounding = SqlSchema.findOneOption({
        Request: S.Struct({
          organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization being founded" })),
          reserved: S.Option(
            S.Struct({
              memberId: MemberId.pipe(S.annotateKey({ description: "The first admin's reserved membership" })),
              userId: UserId.pipe(S.annotateKey({ description: "The account eligible to claim the reservation" })),
              email: AccountEmail.pipe(S.annotateKey({ description: "The address the account must have verified" }))
            })
          ).pipe(S.annotateKey({ description: "The first admin reservation when test accounts are enabled" }))
        }),
        Result: StoredFounding,
        execute: ({ organizationId, reserved }) => {
          const linked = sql`
              SELECT organization.name, admin.id AS memberId, admin.userId
              FROM organization
              LEFT JOIN member AS admin ON admin.id = (
                SELECT id FROM member
                WHERE organizationId = organization.id AND role = 'admin'
                  AND removedAt IS NULL AND userId IS NOT NULL
                ORDER BY createdAt, id
                LIMIT 1
              )
              WHERE organization.id = ${organizationId}
            `
          if (O.isNone(reserved)) return linked
          const { memberId, userId, email } = reserved.value
          return sql`
              WITH linked AS (${linked})
              SELECT linked.name, COALESCE(linked.memberId, pending.id) AS memberId,
                     COALESCE(linked.userId, CASE WHEN pending.id IS NOT NULL THEN account.id END) AS userId
              FROM linked
              LEFT JOIN "user" AS account ON linked.memberId IS NULL AND account.id = ${userId}
                AND account.email = ${email} AND account.emailVerified = 1
                AND NOT EXISTS (SELECT 1 FROM member WHERE organizationId = ${organizationId} AND userId = ${userId})
              LEFT JOIN member AS pending ON pending.id = ${memberId} AND account.id IS NOT NULL
                AND pending.organizationId = ${organizationId} AND pending.role = 'admin'
                AND pending.removedAt IS NULL AND pending.userId IS NULL
            `
        }
      })
      const storedFounding: FoundingAccountsShape["storedFounding"] = (organizationId) =>
        rosterFounding({
          organizationId,
          reserved: reservedFirstAdmin({ accounts: reservations, organization: organizationId })
        }).pipe(
          Effect.catchTags({
            SqlError: (failure) => storageUnreachable({ during: "Read", failure }),
            SchemaError: () => Effect.die(Invariant.make({ message: "The D1 founding roster did not decode" }))
          })
        )
      const canFound: FoundingAccountsShape["canFound"] = Effect.fn("FoundingAccounts.canFound")(
        function* (id): Effect.fn.Return<boolean, StorageUnavailable> {
          const account = yield* adapter
            .findOne({ model: "user", where: [{ field: "id", value: id }], select: ["id"] })
            .pipe(Effect.catchTag("BetterAuthError", (failure) => storageUnreachable({ during: "Read", failure })))
          if (O.isNone(account)) return false
          const roster = yield* rosterAccount(id).pipe(
            Effect.catchTags({
              SqlError: (failure) => storageUnreachable({ during: "Read", failure }),
              SchemaError: () => Effect.die(Invariant.make({ message: "The D1 account id did not decode" }))
            })
          )
          return O.isSome(roster)
        }
      )
      return FoundingAccounts.of({ canFound, storedFounding })
    })
  )
}
