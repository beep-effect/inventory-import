/**
 * One event of an account's claim, and what it makes of the claim.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { MemberId } from "@inventory/kernel/Ids"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as MemberAccountState from "../MemberAccount.state.ts"

/**
 * The member who held the account was removed, and the account is free in the organization again
 *
 * **Details**
 *
 * Recorded beside the member's `MemberRemoved`, so the person can be added again later, under a new member id.
 *
 * @see {@link evolve} for when the claim becomes available again
 * @category models
 */
export class Event extends Domain.Event(
  "AccountReleased",
  { memberId: MemberId.pipe(S.annotateKey({ description: "The member removed, who held the account" })) },
  $I.named("AccountReleased", {
    description: "The member who held the account was removed, and the account is free in the organization again"
  })
) {}

/**
 * What a claim is after `AccountReleased`: free, when the event's member held it.
 *
 * **Details**
 *
 * The {@link MemberAccountState.State} stays unchanged if another member holds the claim or it is already free.
 *
 * **Example** (Release a held account)
 *
 * ```ts
 * import { MemberId } from "@inventory/kernel/Ids"
 * import * as MemberAccountState from "@inventory/access-domain/MemberAccount/MemberAccount.state"
 * import * as AccountReleased from "@inventory/access-domain/MemberAccount/events/AccountReleased.event"
 *
 * const free = AccountReleased.evolve(
 *   MemberAccountState.Held.make({ memberId: MemberId.make("m2") }),
 *   AccountReleased.Event.make({ memberId: MemberId.make("m2") })
 * )
 *
 * MemberAccountState.guards.Free(free) // => true
 * ```
 *
 * @see {@link Event} for the AccountReleased event applied to the prior state
 * @category combinators
 */
export const evolve = evolveBy((s: MemberAccountState.State, e: Event): MemberAccountState.State =>
  MemberAccountState.guards.Held(s) && s.memberId === e.memberId ? MemberAccountState.Free.make({}) : s
)
