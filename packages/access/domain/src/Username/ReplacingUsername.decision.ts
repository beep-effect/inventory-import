/**
 * Release the old claim and take its replacement atomically.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { AccountUsername } from "./AccountUsername.aggregate.ts"
import { UsernameClaim } from "./UsernameClaim.aggregate.ts"
import * as ReplaceUsername from "./commands/ReplaceUsername.command.ts"

/**
 * Release the old claim and take its replacement atomically
 *
 * @see {@link ReplaceUsername.decide} for how the account and name changes are chosen together
 * @category models
 */
export class ReplacingUsername extends Domain.Decision(
  ReplaceUsername.Command,
  {
    reads: { account: AccountUsername, previous: UsernameClaim, replacement: UsernameClaim },
    keyOf: (command: ReplaceUsername.Command) => ({
      account: command.userId,
      previous: command.previous,
      replacement: command.replacement
    }),
    decide: ReplaceUsername.decide
  },
  $I.named("ReplacingUsername", { description: "Release the old claim and take its replacement atomically" })
) {}
