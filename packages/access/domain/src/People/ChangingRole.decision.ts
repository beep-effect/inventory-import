/**
 * A member's role changed, decided across the organization, the member and the sender, and recorded on the member
 * and the organization or on neither. The one thing not to break: every check in {@link ChangeRole.decide}
 * (`ChangeRole.command.ts`) and `openMembership` that refuses a change has its rule in
 * `ChangingRole.transition.ts`, so a check that is removed breaks a named rule under Verify.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Member } from "../Member/Member.aggregate.ts"
import { Organization } from "../Organization/Organization.aggregate.ts"
import { $I } from "../internal/identity.ts"
import {
  NoAgentChangesAMember,
  NoOperatorChangesAMember,
  OnlyAMemberWhoIsInIsChanged,
  OnlyAnAdminInTheRecordChangesAMember,
  TheAdminCountMovesOnlyWithTheMembersRole,
  TheMemberHoldsTheRoleAsked
} from "./ChangingRole.transition.ts"
import * as ChangeRole from "./commands/ChangeRole.command.ts"

/**
 * A member's role changed by an admin, recorded on the member and the organization, or on neither
 *
 * **Details**
 *
 * It reads the {@link Organization} and two {@link Member} records, one for the person whose role changes and
 * one for the sender. Both use the key `<organizationId>/<memberId>`. An admin changing their own role names
 * one instance twice, and both names read its one state.
 *
 * @see {@link ChangeRole.decide} for the checks and events for this decision
 * @category models
 */
export class ChangingRole extends Domain.Decision(
  ChangeRole.Command,
  {
    reads: { organization: Organization, member: Member, sender: Member },
    keyOf: (cmd: ChangeRole.Command) => ({
      organization: cmd.organizationId,
      member: `${cmd.organizationId}/${cmd.memberId}`,
      sender: `${cmd.organizationId}/${cmd.by}`
    }),
    decide: ChangeRole.decide,
    transitions: {
      NoOperatorChangesAMember,
      NoAgentChangesAMember,
      OnlyAnAdminInTheRecordChangesAMember,
      OnlyAMemberWhoIsInIsChanged,
      TheAdminCountMovesOnlyWithTheMembersRole,
      TheMemberHoldsTheRoleAsked
    }
  },
  $I.named("ChangingRole", {
    description: "A member's role changed by an admin, recorded on the member and the organization, or on neither"
  })
) {}
