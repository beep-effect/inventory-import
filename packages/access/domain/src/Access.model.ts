/**
 * The access model: organizations and their members, as aggregates, with the founding, the change of a role and the
 * removal decided across them. Held in memory only for now; nothing a person sees uses it yet. The one thing not to
 * break: what it records holds ids and roles only, never a name or an email of a person.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Member } from "./Member/Member.aggregate.ts"
import { Organization } from "./Organization/Organization.aggregate.ts"
import { ChangingRole } from "./People/ChangingRole.decision.ts"
import { Founding } from "./People/Founding.decision.ts"
import { RemovingMember } from "./People/RemovingMember.decision.ts"
import { $I } from "./internal/identity.ts"

/**
 * Organizations and their members, founded by an operator and changed by their admins
 *
 * @category models
 */
export class Access extends Domain.Model(
  "Access",
  {
    aggregates: [Organization, Member],
    decisions: [Founding, ChangingRole, RemovingMember]
  },
  $I.named("Access", {
    description: "Organizations and their members, founded by an operator and changed by their admins"
  })
) {}
