/**
 * A member removed, decided across the organization, the member, the sender and the claim of the member's account,
 * and recorded on the member, the organization and the claim or on none. The one thing not to break: every check in
 * {@link RemoveMember.decide} (`RemoveMember.command.ts`) and `openMembership` that refuses a removal has its rule
 * in `RemovingMember.transition.ts`, so a check that is removed breaks a named rule under Verify.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Member } from "../Member/Member.aggregate.ts"
import { MemberAccount } from "../MemberAccount/MemberAccount.aggregate.ts"
import { Organization } from "../Organization/Organization.aggregate.ts"
import { $I } from "../internal/identity.ts"
import {
  AClaimOfAnotherMemberStaysHeld,
  ARemovedMemberIsRemoved,
  NoAgentChangesAMember,
  NoOperatorChangesAMember,
  OnlyAMemberWhoIsInIsChanged,
  OnlyAnAdminInTheRecordChangesAMember,
  TheAccountNamedIsTheMembers,
  TheAdminCountMovesOnlyWithTheMembersRole,
  TheRemovedMembersAccountIsFree
} from "./RemovingMember.transition.ts"
import * as RemoveMember from "./commands/RemoveMember.command.ts"

/**
 * A member removed by an admin, recorded on the member, the organization and the account's claim, or on none
 *
 * **Details**
 *
 * It reads the organization, the member removed and the sender, both members keyed `<organizationId>/<memberId>`, and
 * the claim of the account the command names, keyed `<organizationId>/<userId>`. An admin removing themselves names
 * one member instance twice, and both names read its one state.
 *
 * @see {@link RemoveMember.decide} for the checks and events for this decision
 * @category models
 */
export class RemovingMember extends Domain.Decision(
  RemoveMember.Command,
  {
    reads: { organization: Organization, member: Member, sender: Member, claim: MemberAccount },
    keyOf: (cmd: RemoveMember.Command) => ({
      organization: cmd.organizationId,
      member: `${cmd.organizationId}/${cmd.memberId}`,
      sender: `${cmd.organizationId}/${cmd.by}`,
      claim: `${cmd.organizationId}/${cmd.userId}`
    }),
    decide: RemoveMember.decide,
    transitions: {
      NoOperatorChangesAMember,
      NoAgentChangesAMember,
      OnlyAnAdminInTheRecordChangesAMember,
      OnlyAMemberWhoIsInIsChanged,
      TheAdminCountMovesOnlyWithTheMembersRole,
      ARemovedMemberIsRemoved,
      TheAccountNamedIsTheMembers,
      TheRemovedMembersAccountIsFree,
      AClaimOfAnotherMemberStaysHeld
    }
  },
  $I.named("RemovingMember", {
    description:
      "A member removed by an admin, recorded on the member, the organization and the account's claim, or on none"
  })
) {}
