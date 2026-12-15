/**
 * The founding of an organization, decided across the organization and its first admin's member record, and recorded
 * on both or on neither. The one thing not to break: every check in `FoundOrganization.decide`
 * (`FoundOrganization.command.ts`) that refuses a founding has its rule in `Founding.transition.ts`, so a check that is
 * removed breaks a named rule under Verify.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Member } from "../Member/Member.aggregate.ts"
import { Organization } from "../Organization/Organization.aggregate.ts"
import { $I } from "../internal/identity.ts"
import {
  AnOrganizationIsFoundedOnce,
  TheFounderIsNotTheOperator,
  TheFounderIsTheAccountNamed,
  TheFounderIsTheOneAdmin
} from "./Founding.transition.ts"
import * as FoundOrganization from "./commands/FoundOrganization.command.ts"

/**
 * An organization founded with its first admin, recorded on the organization and on the member, or on neither
 *
 * **Details**
 *
 * It reads the organization the command names and the member record of its first admin, keyed
 * `<organizationId>/<memberId>`. The first admin is never the operator who founds.
 *
 * @category models
 */
export class Founding extends Domain.Decision(
  FoundOrganization.Command,
  {
    reads: { organization: Organization, founder: Member },
    keyOf: (cmd: FoundOrganization.Command) => ({
      organization: cmd.organizationId,
      founder: `${cmd.organizationId}/${cmd.memberId}`
    }),
    decide: FoundOrganization.decide,
    transitions: {
      TheFounderIsNotTheOperator,
      AnOrganizationIsFoundedOnce,
      TheFounderIsTheOneAdmin,
      TheFounderIsTheAccountNamed
    }
  },
  $I.named("Founding", {
    description:
      "An organization founded with its first admin, recorded on the organization and on the member, or on neither"
  })
) {}
