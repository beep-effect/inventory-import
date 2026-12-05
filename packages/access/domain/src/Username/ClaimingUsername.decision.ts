/**
 * Reserve a username and assign it to the account together.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { AccountUsername } from "./AccountUsername.aggregate.ts"
import { UsernameChanged } from "./UsernameChanged.rejection.ts"
import { UsernameClaim } from "./UsernameClaim.aggregate.ts"
import { UsernameTaken } from "./UsernameTaken.rejection.ts"
import { ClaimUsername } from "./commands/ClaimUsername.command.ts"
import { AccountUsernameSet } from "./events/AccountUsernameSet.event.ts"
import { UsernameClaimed } from "./events/UsernameClaimed.event.ts"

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
      if (O.isSome(O.fromNullOr(account.state))) return UsernameChanged.make({})
      if (O.isSome(O.fromNullOr(claim.state))) return UsernameTaken.make({})
      return [
        account.record(AccountUsernameSet.make({ username: claim.id })),
        claim.record(UsernameClaimed.make({ userId: account.id }))
      ]
    }
  },
  $I.named("ClaimingUsername", { description: "Reserve a username and assign it to the account together" })
) {}
