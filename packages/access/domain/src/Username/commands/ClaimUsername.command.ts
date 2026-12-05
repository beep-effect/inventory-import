/**
 * Give an account its first sign-in name.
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
