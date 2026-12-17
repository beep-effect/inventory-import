/**
 * Give an account its first sign-in name.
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

/**
 * Give an account its first sign-in name
 *
 * @see {@link decide} for the ownership checks before reserving the first name
 * @category models
 */
export class Command extends Domain.Command(
  "ClaimUsername",
  {
    input: { userId: UserId, username: Username },
    events: [AccountUsernameSet.Event, UsernameClaimed.Event],
    rejects: [UsernameTaken, UsernameChanged]
  },
  $I.named("ClaimUsername", { description: "Give an account its first sign-in name" })
) {}

/**
 * Reserve the name requested by {@link Command} with {@link UsernameClaimed.Event} and assign it to the
 * account with {@link AccountUsernameSet.Event} in the same decision.
 *
 * @see {@link UsernameTaken} for the refusal when another account holds the requested name
 * @see {@link UsernameChanged} for what happens when the account no longer matches the request
 * @category getters
 */
export const decide = ({
  account,
  claim
}: {
  readonly account: Domain.Decision.Read<typeof AccountUsername>
  readonly claim: Domain.Decision.Read<typeof UsernameClaim>
}) => {
  if (account.state === claim.id && claim.state === account.id) return []
  if (O.isSome(O.fromNullOr(account.state))) return UsernameChanged.make({})
  if (O.isSome(O.fromNullOr(claim.state))) return UsernameTaken.make({})
  return [
    account.record(AccountUsernameSet.Event.make({ username: claim.id })),
    claim.record(UsernameClaimed.Event.make({ userId: account.id }))
  ]
}
