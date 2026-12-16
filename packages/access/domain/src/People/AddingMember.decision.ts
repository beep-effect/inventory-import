/**
 * A person added as a member, decided across the organization, the member, the sender and the claim of the person's
 * account, and recorded on the member, the organization and the claim or on none. The one thing not to break: every
 * check in {@link AddMember.decide} (`AddMember.command.ts`) and `openAdding` that refuses an add has its rule in
 * `AddingMember.transition.ts`, or a story where the refusal changes no state (the same account under another role,
 * or another account under the id). `Prove` checks a decision's rules only on a step that records, so a refusal or
 * an add that records nothing is held by a story.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Member } from "../Member/Member.aggregate.ts"
import { MemberAccount } from "../MemberAccount/MemberAccount.aggregate.ts"
import { Organization } from "../Organization/Organization.aggregate.ts"
import { $I } from "../internal/identity.ts"
import {
  AJoinedMemberHoldsTheAccountsClaim,
  AJoinedMemberIsInTheOrganizationAndIdAsked,
  AnAccountJoinsAnOrganizationOnce,
  NoAgentAddsAMember,
  NoOperatorAddsAMember,
  OnlyAFoundedOrganizationIsAddedTo,
  OnlyAMemberWhoNeverJoinedJoins,
  OnlyAnAdminInTheRecordAddsAMember,
  TheAdminCountMovesOnlyWithTheMembersRole,
  TheCountedJoinNamesTheAccountClaimed,
  TheMemberIsInAsTheAccountAndRoleAsked
} from "./AddingMember.transition.ts"
import * as AddMember from "./commands/AddMember.command.ts"

/**
 * A person added by an admin, recorded on the member, the organization and the account's claim, or on none
 *
 * **Details**
 *
 * The decision reads the {@link Organization} and looks up two {@link Member} records within it. The new member
 * is keyed by `<organizationId>/<memberId>` and the sender by `<organizationId>/<by>`. If an admin adds
 * themselves, both lookups read the same state. The {@link MemberAccount} claim is keyed by
 * `<organizationId>/<userId>`.
 *
 * @see {@link AddMember.decide} for the checks and events for this decision
 * @category models
 */
export class AddingMember extends Domain.Decision(
  AddMember.Command,
  {
    reads: { organization: Organization, member: Member, sender: Member, claim: MemberAccount },
    keyOf: (cmd: AddMember.Command) => ({
      organization: cmd.organizationId,
      member: `${cmd.organizationId}/${cmd.memberId}`,
      sender: `${cmd.organizationId}/${cmd.by}`,
      claim: `${cmd.organizationId}/${cmd.userId}`
    }),
    decide: AddMember.decide,
    transitions: {
      NoOperatorAddsAMember,
      NoAgentAddsAMember,
      OnlyAnAdminInTheRecordAddsAMember,
      OnlyAFoundedOrganizationIsAddedTo,
      OnlyAMemberWhoNeverJoinedJoins,
      AnAccountJoinsAnOrganizationOnce,
      TheMemberIsInAsTheAccountAndRoleAsked,
      AJoinedMemberIsInTheOrganizationAndIdAsked,
      AJoinedMemberHoldsTheAccountsClaim,
      TheAdminCountMovesOnlyWithTheMembersRole,
      TheCountedJoinNamesTheAccountClaimed
    }
  },
  $I.named("AddingMember", {
    description:
      "A person added by an admin, recorded on the member, the organization and the account's claim, or on none"
  })
) {}
