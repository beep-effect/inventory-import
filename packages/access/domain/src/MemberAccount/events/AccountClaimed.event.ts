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
 * A member of the organization took the account
 *
 * **Details**
 *
 * Recorded beside the member's `MemberJoined`, in the founding or the add that made them a member, so the account is
 * in the organization under one member id at a time.
 *
 * @see {@link evolve} for how the member takes the account claim
 * @category models
 */
export class Event extends Domain.Event(
  "AccountClaimed",
  { memberId: MemberId.pipe(S.annotateKey({ description: "The member who took the account" })) },
  $I.named("AccountClaimed", { description: "A member of the organization took the account" })
) {}

/**
 * What a claim is after `AccountClaimed`: held by the event's member.
 *
 * **Details**
 *
 * Only a {@link MemberAccountState.Free} claim can change. A {@link MemberAccountState.Held} claim stays as it is.
 *
 * **Example** (Claim a free account)
 *
 * ```ts
 * import { MemberId } from "@inventory/kernel/Ids"
 * import * as MemberAccountState from "@inventory/access-domain/MemberAccount/MemberAccount.state"
 * import * as AccountClaimed from "@inventory/access-domain/MemberAccount/events/AccountClaimed.event"
 *
 * const held = AccountClaimed.evolve(
 *   MemberAccountState.Free.make({}),
 *   AccountClaimed.Event.make({ memberId: MemberId.make("m2") })
 * )
 *
 * MemberAccountState.guards.Held(held) && held.memberId // => MemberId.make("m2")
 * ```
 *
 * @see {@link Event} for the AccountClaimed event applied to the prior state
 * @category combinators
 */
export const evolve = evolveBy((s: MemberAccountState.State, e: Event): MemberAccountState.State =>
  MemberAccountState.guards.Free(s) ? MemberAccountState.Held.make({ memberId: e.memberId }) : s
)
