/**
 * Replace the account's expected sign-in name.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import { Username } from "@inventory/access-contract/Session/values/Username.value"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import type { AccountUsername } from "../AccountUsername.aggregate.ts"
import { UsernameChanged } from "../UsernameChanged.rejection.ts"
import type { UsernameClaim } from "../UsernameClaim.aggregate.ts"
import { UsernameTaken } from "../UsernameTaken.rejection.ts"
import * as AccountUsernameSet from "../events/AccountUsernameSet.event.ts"
import * as UsernameClaimed from "../events/UsernameClaimed.event.ts"
import * as UsernameReleased from "../events/UsernameReleased.event.ts"

/**
 * Replace the account's expected sign-in name
 *
 * @see {@link decide} for the ownership checks before releasing the old name
 * @category models
 */
export class Command extends Domain.Command(
  "ReplaceUsername",
  {
    input: { userId: UserId, previous: Username, replacement: Username },
    events: [AccountUsernameSet.Event, UsernameClaimed.Event, UsernameReleased.Event],
    rejects: [UsernameTaken, UsernameChanged]
  },
  $I.named("ReplaceUsername", { description: "Replace the account's expected sign-in name" })
) {}

/**
 * Check the owner expected by {@link Command} before releasing the old name and taking its replacement.
 *
 * @see {@link UsernameTaken} for the refusal when another account holds the requested name
 * @see {@link UsernameChanged} for what happens when the account no longer matches the request
 * @category getters
 */
export const decide = ({
  account,
  previous,
  replacement
}: {
  readonly account: Domain.Decision.Read<typeof AccountUsername>
  readonly previous: Domain.Decision.Read<typeof UsernameClaim>
  readonly replacement: Domain.Decision.Read<typeof UsernameClaim>
}) => {
  if (account.state === replacement.id && replacement.state === account.id) return []
  if (account.state !== previous.id || previous.state !== account.id) return UsernameChanged.make({})
  if (O.isSome(O.fromNullOr(replacement.state))) return UsernameTaken.make({})
  return [
    account.record(AccountUsernameSet.Event.make({ username: replacement.id })),
    previous.record(UsernameReleased.Event.make({ userId: account.id })),
    replacement.record(UsernameClaimed.Event.make({ userId: account.id }))
  ]
}
