/**
 * A member removed, decided across the organization, the member and the sender, and recorded on the member and the
 * organization or on neither. The one thing not to break: every check in `RemoveMember.decide`
 * (`RemoveMember.command.ts`) and `openMembership` that refuses a removal has its rule in
 * `RemovingMember.transition.ts`, so a check that is removed breaks a named rule under Verify.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Member } from "../Member/Member.aggregate.ts"
import { Organization } from "../Organization/Organization.aggregate.ts"
import { $I } from "../internal/identity.ts"
import {
  ARemovedMemberIsRemoved,
  NoAgentChangesAMember,
  NoOperatorChangesAMember,
  OnlyAMemberWhoIsInIsChanged,
  OnlyAnAdminInTheRecordChangesAMember,
  TheAdminCountMovesOnlyWithTheMembersRole
} from "./RemovingMember.transition.ts"
import * as RemoveMember from "./commands/RemoveMember.command.ts"

/**
 * A member removed by an admin, recorded on the member and the organization, or on neither
 *
 * **Details**
 *
 * It reads the organization, the member removed and the sender, both members keyed `<organizationId>/<memberId>`. An
 * admin removing themselves names one instance twice, and both names read its one state.
 *
 * @category models
 */
export class RemovingMember extends Domain.Decision(
  RemoveMember.Command,
  {
    reads: { organization: Organization, member: Member, sender: Member },
    keyOf: (cmd: RemoveMember.Command) => ({
      organization: cmd.organizationId,
      member: `${cmd.organizationId}/${cmd.memberId}`,
      sender: `${cmd.organizationId}/${cmd.by}`
    }),
    decide: RemoveMember.decide,
    transitions: {
      NoOperatorChangesAMember,
      NoAgentChangesAMember,
      OnlyAnAdminInTheRecordChangesAMember,
      OnlyAMemberWhoIsInIsChanged,
      TheAdminCountMovesOnlyWithTheMembersRole,
      ARemovedMemberIsRemoved
    }
  },
  $I.named("RemovingMember", {
    description: "A member removed by an admin, recorded on the member and the organization, or on neither"
  })
) {}
