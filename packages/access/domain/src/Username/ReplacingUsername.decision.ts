/**
 * Release the old claim and take its replacement atomically.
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
import { ReplaceUsername } from "./commands/ReplaceUsername.command.ts"
import { AccountUsernameSet } from "./events/AccountUsernameSet.event.ts"
import { UsernameClaimed } from "./events/UsernameClaimed.event.ts"
import { UsernameReleased } from "./events/UsernameReleased.event.ts"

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
      if (O.isSome(O.fromNullOr(replacement.state))) return UsernameTaken.make({})
      return [
        account.record(AccountUsernameSet.make({ username: replacement.id })),
        previous.record(UsernameReleased.make({ userId: account.id })),
        replacement.record(UsernameClaimed.make({ userId: account.id }))
      ]
    }
  },
  $I.named("ReplacingUsername", { description: "Release the old claim and take its replacement atomically" })
) {}
