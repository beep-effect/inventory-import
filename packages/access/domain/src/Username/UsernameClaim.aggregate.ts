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
import * as UsernameClaimed from "./events/UsernameClaimed.event.ts"
import * as UsernameReleased from "./events/UsernameReleased.event.ts"

/**
 * The account that holds this sign-in name
 *
 * @see {@link UsernameClaimed.Event} for how ownership starts
 * @see {@link UsernameReleased.Event} for when another account can claim the name
 * @category models
 */
export class UsernameClaim extends Domain.Aggregate(
  "UsernameClaim",
  {
    id: Username,
    state: S.NullOr(UserId),
    initial: null,
    events: [UsernameClaimed.Event, UsernameReleased.Event],
    evolve: { UsernameClaimed: (_, event) => UsernameClaimed.evolve(event), UsernameReleased: UsernameReleased.evolve }
  },
  $I.named("UsernameClaim", { description: "The account that holds this sign-in name" })
) {}
