/**
 * The account that holds this sign-in name.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Username } from "@inventory/access-contract/Session/values/Username.value"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import { UsernameClaimed } from "./events/UsernameClaimed.event.ts"
import { UsernameReleased } from "./events/UsernameReleased.event.ts"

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
