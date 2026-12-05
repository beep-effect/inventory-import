/**
 * Replace the account's expected sign-in name.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Username } from "@inventory/access-contract/Session/values/Username.value"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { UsernameChanged } from "../UsernameChanged.rejection.ts"
import { UsernameTaken } from "../UsernameTaken.rejection.ts"
import { AccountUsernameSet } from "../events/AccountUsernameSet.event.ts"
import { UsernameClaimed } from "../events/UsernameClaimed.event.ts"
import { UsernameReleased } from "../events/UsernameReleased.event.ts"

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
