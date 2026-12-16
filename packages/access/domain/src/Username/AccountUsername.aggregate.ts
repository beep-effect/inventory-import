/**
 * The current sign-in name of a stable account.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Username } from "@inventory/access-contract/Session/values/Username.value"
import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import * as AccountUsernameSet from "./events/AccountUsernameSet.event.ts"

/**
 * The current sign-in name of a stable account
 *
 * @see {@link AccountUsernameSet.Event} for the change that assigns an account its current name
 * @category models
 */
export class AccountUsername extends Domain.Aggregate(
  "AccountUsername",
  {
    id: UserId,
    state: S.NullOr(Username),
    initial: null,
    events: [AccountUsernameSet.Event],
    evolve: { AccountUsernameSet: (_, event) => AccountUsernameSet.evolve(event) }
  },
  $I.named("AccountUsername", { description: "The current sign-in name of a stable account" })
) {}
