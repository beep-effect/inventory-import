/**
 * A member's sign-in name and the account that holds each name. Claiming a name or replacing it records every
 * change in one Alchemy decision. Its account key is the authenticated subject's stable user ID.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Username } from "@inventory/access-contract/Session/values/Username.value"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"

/**
 * The account now signs in with this name
 *
 * @category models
 */
export class AccountUsernameSet extends Domain.Event(
  "AccountUsernameSet",
  { username: Username },
  $I.named("AccountUsernameSet", { description: "The account now signs in with this name" })
) {}

/**
 * The account that acquired this username
 *
 * @category models
 */
export class UsernameClaimed extends Domain.Event(
  "UsernameClaimed",
  { userId: UserId },
  $I.named("UsernameClaimed", { description: "The account that acquired this username" })
) {}

/**
 * The account that released this username
 *
 * @category models
 */
export class UsernameReleased extends Domain.Event(
  "UsernameReleased",
  { userId: UserId },
  $I.named("UsernameReleased", { description: "The account that released this username" })
) {}

/**
 * The current sign-in name of a stable account
 *
 * @category models
 */
export class AccountUsername extends Domain.Aggregate(
  "AccountUsername",
  {
    id: UserId,
    state: S.NullOr(Username),
    initial: null,
    events: [AccountUsernameSet],
    evolve: { AccountUsernameSet: (_, event) => event.username }
  },
  $I.named("AccountUsername", { description: "The current sign-in name of a stable account" })
) {}

/**
 * The account that holds this sign-in name
 *
 * @category models
 */
export class UsernameClaim extends Domain.Aggregate(
  "UsernameClaim",
  {
    id: Username,
    state: S.NullOr(UserId),
    initial: null,
    events: [UsernameClaimed, UsernameReleased],
    evolve: { UsernameClaimed: (_, event) => event.userId, UsernameReleased: () => null }
  },
  $I.named("UsernameClaim", { description: "The account that holds this sign-in name" })
) {}

/**
 * Another account holds the requested sign-in name
 *
 * @category errors
 */
export class UsernameTaken extends Domain.Rejection(
  "UsernameTaken",
  {},
  $I.named("UsernameTaken", { description: "Another account holds the requested sign-in name" })
) {}

/**
 * The account setting has changed since it was read
 *
 * @category errors
 */
export class UsernameChanged extends Domain.Rejection(
  "UsernameChanged",
  {},
  $I.named("UsernameChanged", { description: "The account setting has changed since it was read" })
) {}

/**
 * Give an account its first sign-in name
 *
 * @category models
 */
export class ClaimUsername extends Domain.Command(
  "ClaimUsername",
  {
    input: { userId: UserId, username: Username },
    events: [AccountUsernameSet, UsernameClaimed],
    rejects: [UsernameTaken, UsernameChanged]
  },
  $I.named("ClaimUsername", { description: "Give an account its first sign-in name" })
) {}

/**
 * Reserve a username and assign it to the account together
 *
 * @category models
 */
export class ClaimingUsername extends Domain.Decision(
  ClaimUsername,
  {
    reads: { account: AccountUsername, claim: UsernameClaim },
    keyOf: (command: ClaimUsername) => ({ account: command.userId, claim: command.username }),
    decide: ({ account, claim }) => {
      if (account.state === claim.id && claim.state === account.id) return []
      if (account.state !== null) return UsernameChanged.make({})
      if (claim.state !== null) return UsernameTaken.make({})
      return [
        account.record(AccountUsernameSet.make({ username: claim.id })),
        claim.record(UsernameClaimed.make({ userId: account.id }))
      ]
    }
  },
  $I.named("ClaimingUsername", { description: "Reserve a username and assign it to the account together" })
) {}

/**
 * Replace the account's expected sign-in name
 *
 * @category models
 */
export class ReplaceUsername extends Domain.Command(
  "ReplaceUsername",
  {
    input: { userId: UserId, previous: Username, replacement: Username },
    events: [AccountUsernameSet, UsernameClaimed, UsernameReleased],
    rejects: [UsernameTaken, UsernameChanged]
  },
  $I.named("ReplaceUsername", { description: "Replace the account's expected sign-in name" })
) {}

/**
 * Release the old claim and take its replacement atomically
 *
 * @category models
 */
export class ReplacingUsername extends Domain.Decision(
  ReplaceUsername,
  {
    reads: { account: AccountUsername, previous: UsernameClaim, replacement: UsernameClaim },
    keyOf: (command: ReplaceUsername) => ({
      account: command.userId,
      previous: command.previous,
      replacement: command.replacement
    }),
    decide: ({ account, previous, replacement }) => {
      if (account.state === replacement.id && replacement.state === account.id) return []
      if (account.state !== previous.id || previous.state !== account.id) return UsernameChanged.make({})
      if (replacement.state !== null) return UsernameTaken.make({})
      return [
        account.record(AccountUsernameSet.make({ username: replacement.id })),
        previous.record(UsernameReleased.make({ userId: account.id })),
        replacement.record(UsernameClaimed.make({ userId: account.id }))
      ]
    }
  },
  $I.named("ReplacingUsername", { description: "Release the old claim and take its replacement atomically" })
) {}

/**
 * The account's current sign-in name
 *
 * @category models
 */
export class CurrentUsername extends Domain.Query(
  "CurrentUsername",
  { input: { userId: UserId }, success: S.NullOr(Username) },
  $I.named("CurrentUsername", { description: "The account's current sign-in name" })
) {}

/**
 * The account that can use this username for sign-in
 *
 * @category models
 */
export class UsernameOwner extends Domain.Query(
  "UsernameOwner",
  { input: { username: Username }, success: S.NullOr(UserId) },
  $I.named("UsernameOwner", { description: "The account that can use this username for sign-in" })
) {}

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
      const claimant = yield* claims.get(UsernameClaim.ref(username))
      if (claimant === null) return null
      // The account is the first stream in the transaction. A delayed release on the name cannot authorize its former owner.
      const current = yield* accounts.get(AccountUsername.ref(claimant))
      return current === username ? claimant : null
    })
  })
)

/**
 * The two private account reads, built on the same aggregate instances as the decisions.
 *
 * @category layers
 */
export const UsernameReads = Layer.merge(currentUsername, usernameOwner)

/**
 * The accounts that hold unique sign-in names
 *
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
