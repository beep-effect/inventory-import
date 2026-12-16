/**
 * The founding of an organization, decided across the organization, its first admin's member record and the claim
 * of their account, and recorded on all three or on none. The one thing not to break: every check in
 * {@link FoundOrganization.decide} (`FoundOrganization.command.ts`) that refuses a founding has its rule in
 * `Founding.transition.ts`, so a check that is removed breaks a named rule under Verify.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Member } from "../Member/Member.aggregate.ts"
import { MemberAccount } from "../MemberAccount/MemberAccount.aggregate.ts"
import { Organization } from "../Organization/Organization.aggregate.ts"
import { $I } from "../internal/identity.ts"
import {
  AnOrganizationIsFoundedOnce,
  TheFounderHoldsTheirAccountsClaim,
  TheFounderIsNotTheOperator,
  TheFounderIsTheAccountNamed,
  TheFounderIsTheOneAdmin,
  TheFoundingNamesItsFounder
} from "./Founding.transition.ts"
import * as FoundOrganization from "./commands/FoundOrganization.command.ts"

/**
 * An organization founded with its first admin, recorded on the organization, the member and the account's claim, or
 * on none
 *
 * **Details**
 *
 * The decision reads the {@link Organization} named by the command, the first admin’s {@link Member} record
 * keyed by `<organizationId>/<memberId>`, and the {@link MemberAccount} claim keyed by `<organizationId>/<userId>`.
 * The operator who founds the organization cannot be its first admin. {@link TheFounderIsNotTheOperator}
 * checks that their user IDs differ.
 *
 * @see {@link FoundOrganization.decide} for the checks and events for this decision
 * @category models
 */
export class Founding extends Domain.Decision(
  FoundOrganization.Command,
  {
    reads: { organization: Organization, founder: Member, claim: MemberAccount },
    keyOf: (cmd: FoundOrganization.Command) => ({
      organization: cmd.organizationId,
      founder: `${cmd.organizationId}/${cmd.memberId}`,
      claim: `${cmd.organizationId}/${cmd.userId}`
    }),
    decide: FoundOrganization.decide,
    transitions: {
      TheFounderIsNotTheOperator,
      AnOrganizationIsFoundedOnce,
      TheFounderIsTheOneAdmin,
      TheFounderIsTheAccountNamed,
      TheFounderHoldsTheirAccountsClaim,
      TheFoundingNamesItsFounder
    }
  },
  $I.named("Founding", {
    description:
      "An organization founded with its first admin, recorded on the organization, the member and the account's claim, or on none"
  })
) {}
