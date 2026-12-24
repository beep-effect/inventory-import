/**
 * The access model: organizations, their members and the claim of each member's account, as aggregates, with the
 * founding, the add of a person, the change of a role and the removal decided across them.
 * The one thing not to break: what it records holds ids and roles only, never
 * a name or an email of a person, and an account is in an organization under one member id at a time.
 *
 * **Details**
 *
 * The model is a listing: its relation, invariants and `sometimes` rules are named here and written in
 * `Access.rules.ts`, where the lock reads their text. The relation is proved; the invariants over every instance at
 * once are only searched over short sequences, and each `sometimes` rule says only that one sequence gets there. Its
 * two queries read what {@link MemberRows} writes. The {@link OrganizationRecord} view tells the site's server
 * whether an organization was founded. {@link AccessHandlers} holds the handlers a host gives the model's Layer.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Layer from "effect/Layer"

import * as Domain from "@alchemy.run/domain"
import type * as Model from "@alchemy.run/domain/Model"

import type { NoticeRecipients } from "@inventory/kernel/NoticeRecipients"

import {
  AMemberCanBeRemoved,
  AMemberWhoIsInIsCounted,
  APersonCanBeAdded,
  ARoleCanBeChanged,
  AnOrganizationCanBeFounded,
  TheClaimsAreTheMembers,
  TheCountsAreTheMembers
} from "./Access.rules.ts"
import { AuditTrail, AuditTrailLive } from "./Activity/AuditTrail.query.ts"
import type { AuditTrailStore } from "./Activity/AuditTrailStore.port.ts"
import { ForgetMember } from "./Member/ForgetMember.rewrite.ts"
import { Member } from "./Member/Member.aggregate.ts"
import { ForgetMemberAccount } from "./MemberAccount/ForgetMemberAccount.rewrite.ts"
import { MemberAccount } from "./MemberAccount/MemberAccount.aggregate.ts"
import { ForgetOrganization } from "./Organization/ForgetOrganization.rewrite.ts"
import { Organization } from "./Organization/Organization.aggregate.ts"
import { OrganizationRecord } from "./Organization/OrganizationRecord.view.ts"
import { AccessRecords } from "./People/AccessRecords.view.ts"
import { AddingMember } from "./People/AddingMember.decision.ts"
import { ChangingRole } from "./People/ChangingRole.decision.ts"
import { Founding } from "./People/Founding.decision.ts"
import { MailOnAdd, MailOnAddLive } from "./People/MailOnAdd.policy.ts"
import type { Mailer } from "./People/Mailer.external.ts"
import type { MemberRowStore } from "./People/MemberRowStore.port.ts"
import { MemberRows, MemberRowsLive } from "./People/MemberRows.projection.ts"
import { People, PeopleLive } from "./People/People.query.ts"
import type { PeopleList } from "./People/PeopleList.port.ts"
import { RemovingMember } from "./People/RemovingMember.decision.ts"
import { $I } from "./internal/identity.ts"

/**
 * Organizations and their members, founded by an operator and changed by their admins, with an account in an
 * organization once
 *
 * **Details**
 *
 * {@link Founding}, {@link AddingMember}, {@link ChangingRole} and {@link RemovingMember} record events on
 * {@link Organization}, {@link Member} and {@link MemberAccount}. The {@link MemberRows} projection writes the
 * rows that {@link People} and {@link AuditTrail} read. {@link OrganizationRecord} shows whether an organization
 * was founded. The relation {@link AMemberWhoIsInIsCounted} is proved. The two invariants,
 * {@link TheCountsAreTheMembers} and {@link TheClaimsAreTheMembers}, are checked only over short sequences.
 * Each `sometimes` rule shows that at least one sequence records that act's event.
 *
 * @see {@link AccessHandlers} for the projection and query handlers a host must provide
 * @category models
 */
export class Access extends Domain.Model(
  "Access",
  {
    aggregates: [Organization, Member, MemberAccount],
    decisions: [Founding, AddingMember, ChangingRole, RemovingMember],
    rewrites: [ForgetOrganization, ForgetMember, ForgetMemberAccount],
    views: [AccessRecords, OrganizationRecord],
    projections: [MemberRows],
    queries: [People, AuditTrail],
    policies: [MailOnAdd],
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

/**
 * The host supplies five ports. {@link MemberRows} writes through {@link MemberRowStore}, {@link People} reads
 * through {@link PeopleList}, and {@link AuditTrail} reads through {@link AuditTrailStore}.
 * {@link MailOnAdd} finds the added person through {@link NoticeRecipients} and sends through {@link Mailer}.
 * The model supplies its own aggregates and decisions. The site provides the stores for unfounded organizations
 * at its HTTP endpoints.
 *
 * @category services
 */
export type AccessModelPorts =
  | MemberRowStore
  | PeopleList
  | AuditTrailStore
  | NoticeRecipients
  | Context.Service.Identifier<typeof Mailer>

/**
 * What `Access.layer` asks of its handlers: the `toLayer` of its projection, its policy and of each query, read
 * from the model itself. Adding a block to {@link Access} without updating {@link AccessHandlers} causes a type error.
 *
 * @category services
 */
export type AccessHandled =
  typeof Access extends Model.ModelClass<string, infer _Provided, infer Handled, infer _Parts> ? Handled : never

/**
 * What `Access.layer` gives the handlers while they are built: a client of each aggregate and decision, and a host of
 * the projection and each query.
 *
 * @see {@link AccessHandlers} for the layer that consumes these clients and hosts
 * @category services
 */
export type AccessHosted =
  typeof Access extends Model.ModelClass<string, infer Provided, infer _Handled, infer _Parts> ? Provided : never

/**
 * Combines the {@link MemberRows} projection writer with the handlers for {@link People}, {@link AuditTrail} and
 * {@link MailOnAdd}.
 *
 * **Details**
 *
 * Its type is the check: `Access.layer` leaves what its handlers require free, so a handler that yields
 * a service outside {@link AccessModelPorts} and the model's own blocks ({@link AccessHosted}) does not
 * type-check here. That includes a driver, SQL or another context's service.
 *
 * @see {@link AccessHandled} for the projection and query handlers this layer must provide
 * @see {@link AccessModelPorts} for the stores needed to run the handlers
 * @category layers
 */
export const AccessHandlers: Layer.Layer<AccessHandled, never, AccessModelPorts | AccessHosted> = Layer.mergeAll(
  MemberRowsLive,
  PeopleLive,
  AuditTrailLive,
  MailOnAddLive
)
