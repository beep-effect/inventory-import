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

import { UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageUnreachable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * Checks that Better Auth knows the account and the D1 member roster can reference it.
 *
 * @category services
 */
export interface FoundingAccountsShape {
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
      const canFound: FoundingAccountsShape["canFound"] = Effect.fn("FoundingAccounts.canFound")(
        function* (id): Effect.fn.Return<boolean, StorageUnavailable> {
          const account = yield* adapter
            .findOne({ model: "user", where: [{ field: "id", value: id }], select: ["id"] })
            .pipe(Effect.catchTag("BetterAuthError", (failure) => storageUnreachable({ during: "Read", failure })))
          if (O.isNone(account)) return false
          const roster = yield* rosterAccount(id).pipe(
            Effect.catchTag("SqlError", (failure) => storageUnreachable({ during: "Read", failure })),
            Effect.catchTag("SchemaError", () =>
              Effect.die(Invariant.make({ message: "The D1 account id did not decode" }))
            )
          )
          return O.isSome(roster)
        }
      )
      return FoundingAccounts.of({ canFound })
    })
  )
}
