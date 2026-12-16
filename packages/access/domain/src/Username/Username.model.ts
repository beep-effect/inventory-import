/**
 * A member's sign-in name and the account that holds each name. Both {@link ClaimingUsername} and
 * {@link ReplacingUsername} record all changes in one decision. Its account key is the authenticated subject's
 * stable user ID.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import type { Username } from "@inventory/access-contract/Session/values/Username.value"
import type { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import { AccountUsername } from "./AccountUsername.aggregate.ts"
import { ClaimingUsername } from "./ClaimingUsername.decision.ts"
import { CurrentUsername } from "./CurrentUsername.query.ts"
import { ReplacingUsername } from "./ReplacingUsername.decision.ts"
import { UsernameClaim } from "./UsernameClaim.aggregate.ts"
import { UsernameOwner } from "./UsernameOwner.query.ts"

const currentUsername = CurrentUsername.toLayer(
  Effect.gen(function* () {
    const accounts = yield* AccountUsername
    return ({ userId }) => accounts.get(AccountUsername.ref(userId))
  })
)

const usernameOwner = UsernameOwner.toLayer(
  Effect.gen(function* () {
    const claims = yield* UsernameClaim
    const accounts = yield* AccountUsername
    return Effect.fn("UsernameOwner.read")(function* ({
      username
    }: {
      readonly username: Username
    }): Effect.fn.Return<UserId | null> {
      const claimant = yield* claims.get(UsernameClaim.ref(username)).pipe(Effect.map(O.fromNullOr))
      if (O.isNone(claimant)) return null
      // The account is the first stream in the transaction. A delayed release on the name cannot authorize its former owner.
      const current = yield* accounts.get(AccountUsername.ref(claimant.value))
      return current === username ? claimant.value : null
    })
  })
)

/**
 * The two private account reads, built on the same aggregate instances as the decisions.
 *
 * @see {@link CurrentUsername} for the name associated with an account
 * @see {@link UsernameOwner} for the reverse lookup from a name to its owner
 * @category layers
 */
export const UsernameReads = Layer.merge(currentUsername, usernameOwner)

/**
 * The accounts that hold unique sign-in names
 *
 * @see {@link ClaimingUsername} for how a first name is reserved
 * @see {@link ReplacingUsername} for how a change releases the previous name
 * @category models
 */
export class Usernames extends Domain.Model(
  "Usernames",
  {
    aggregates: [AccountUsername, UsernameClaim],
    decisions: [ClaimingUsername, ReplacingUsername],
    queries: [CurrentUsername, UsernameOwner]
  },
  $I.named("Usernames", { description: "The accounts that hold unique sign-in names" })
) {}
