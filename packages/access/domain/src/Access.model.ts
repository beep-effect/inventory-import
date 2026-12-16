/**
 * The access model: organizations, their members and the claim of each member's account, as aggregates, with the
 * founding, the add of a person, the change of a role and the removal decided across them. Held in memory only for
 * now; nothing a person sees uses it yet. The one thing not to break: what it records holds ids and roles only, never
 * a name or an email of a person, and an account is in an organization under one member id at a time.
 *
 * **Details**
 *
 * The model is a listing: its relation, invariants and `sometimes` rules are named here and written in
 * `Access.rules.ts`, where the lock reads their text. The relation is proved; the invariants over every instance at
 * once are only searched over short sequences, and each `sometimes` rule says only that one sequence gets there.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import {
  AMemberCanBeRemoved,
  AMemberWhoIsInIsCounted,
  APersonCanBeAdded,
  ARoleCanBeChanged,
  AnOrganizationCanBeFounded,
  TheClaimsAreTheMembers,
  TheCountsAreTheMembers
} from "./Access.rules.ts"
import { Member } from "./Member/Member.aggregate.ts"
import { MemberAccount } from "./MemberAccount/MemberAccount.aggregate.ts"
import { Organization } from "./Organization/Organization.aggregate.ts"
import { AddingMember } from "./People/AddingMember.decision.ts"
import { ChangingRole } from "./People/ChangingRole.decision.ts"
import { Founding } from "./People/Founding.decision.ts"
import { MemberRows } from "./People/MemberRows.projection.ts"
import { RemovingMember } from "./People/RemovingMember.decision.ts"
import { $I } from "./internal/identity.ts"

/**
 * Organizations and their members, founded by an operator and changed by their admins, with an account in an
 * organization once
 *
 * **Details**
 *
 * Three aggregates (`Organization`, `Member`, `MemberAccount`) and the four decisions that record on them. Its
 * relation is proved; its two invariants are searched over short sequences and never proved; each `sometimes` rule
 * says only that one sequence records that act's event.
 *
 * @category models
 */
export class Access extends Domain.Model(
  "Access",
  {
    aggregates: [Organization, Member, MemberAccount],
    decisions: [Founding, AddingMember, ChangingRole, RemovingMember],
    projections: [MemberRows],
    relations: {
      AMemberWhoIsInIsCounted: Domain.Relation({
        over: { organization: Organization, member: Member },
        holds: AMemberWhoIsInIsCounted
      })
    },
    invariants: {
      TheCountsAreTheMembers,
      TheClaimsAreTheMembers
    },
    sometimes: {
      AnOrganizationCanBeFounded,
      APersonCanBeAdded,
      ARoleCanBeChanged,
      AMemberCanBeRemoved
    }
  },
  $I.named("Access", {
    description:
      "Organizations and their members, founded by an operator and changed by their admins, with an account in an organization once"
  })
) {}
