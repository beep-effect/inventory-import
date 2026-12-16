/**
 * Reserve a username and assign it to the account together.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { AccountUsername } from "./AccountUsername.aggregate.ts"
import { UsernameClaim } from "./UsernameClaim.aggregate.ts"
import * as ClaimUsername from "./commands/ClaimUsername.command.ts"

/**
 * Reserve a username and assign it to the account together
 *
 * @see {@link ClaimUsername.decide} for how the account and name changes are chosen together
 * @category models
 */
export class ClaimingUsername extends Domain.Decision(
  ClaimUsername.Command,
  {
    reads: { account: AccountUsername, claim: UsernameClaim },
    keyOf: (command: ClaimUsername.Command) => ({ account: command.userId, claim: command.username }),
    decide: ClaimUsername.decide
  },
  $I.named("ClaimingUsername", { description: "Reserve a username and assign it to the account together" })
) {}
