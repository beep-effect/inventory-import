/**
 * One account's claim in one organization as its own instance, keyed `<organizationId>/<userId>`: free, or held by
 * the one member the account is there. It decides nothing alone: `Founding` and `AddingMember` claim it beside the
 * member's joining, and `RemovingMember` releases it beside the member's removal. The one thing not to break: an
 * account is in an organization under one member id at a time, and the claim holds that id only, never an email.
 *
 * **Details**
 *
 * Keyed by the account, not by an email: an email is a `Redacted` by type and can change, and a member is one account
 * in one organization. Verify reads the code of the files listed here, not only their types: the `.event.ts`
 * evolves, the {@link AClaimChangesHolderOnlyThroughFree} rule and the `.state.ts` cases. The state is the union
 * itself, not a suspended one, because the prover reads the state's schema as it is written.
 *
 * {@link AccountClaimed.Event} and {@link AccountReleased.Event} update {@link MemberAccountState.State},
 * which records whether the account is free or held by a member.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import * as MemberAccountState from "./MemberAccount.state.ts"
import { AClaimChangesHolderOnlyThroughFree } from "./MemberAccount.transition.ts"
import * as AccountClaimed from "./events/AccountClaimed.event.ts"
import * as AccountReleased from "./events/AccountReleased.event.ts"

/**
 * One account's claim in one organization: free, or held by one member
 *
 * **Details**
 *
 * The {@link MemberAccountState.State} tracks whether a member holds the account claim.
 * It has no command of its own, so the rules of who may claim or release it are rules of the decisions that record on
 * it.
 *
 * @category models
 */
export class MemberAccount extends Domain.Aggregate(
  "MemberAccount",
  {
    id: S.String,
    state: MemberAccountState.State,
    initial: MemberAccountState.Free.make({}),
    transitions: { AClaimChangesHolderOnlyThroughFree },
    events: [AccountClaimed.Event, AccountReleased.Event],
    evolve: {
      AccountClaimed: AccountClaimed.evolve,
      AccountReleased: AccountReleased.evolve
    }
  },
  $I.named("MemberAccount", { description: "One account's claim in one organization: free, or held by one member" })
) {}
