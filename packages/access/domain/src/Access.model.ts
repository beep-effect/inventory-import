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
 * two queries read what `MemberRows` writes, its view {@link OrganizationRecord} tells the site's server whether an
 * organization was founded, and {@link AccessHandlers} holds the handlers a host gives the model's Layer.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import * as Domain from "@alchemy.run/domain"
import type * as Model from "@alchemy.run/domain/Model"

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
import { Member } from "./Member/Member.aggregate.ts"
import { MemberAccount } from "./MemberAccount/MemberAccount.aggregate.ts"
import { Organization } from "./Organization/Organization.aggregate.ts"
import { OrganizationRecord } from "./Organization/OrganizationRecord.view.ts"
import { AddingMember } from "./People/AddingMember.decision.ts"
import { ChangingRole } from "./People/ChangingRole.decision.ts"
import { Founding } from "./People/Founding.decision.ts"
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
 * Three aggregates ({@link Organization}, {@link Member}, {@link MemberAccount}) and the four decisions that record
 * on them, the projection that writes each organization's people and their lines, the two queries that read them
 * back ({@link People}, {@link AuditTrail}), and the view that says whether an organization was founded
 * ({@link OrganizationRecord}). Its relation is proved; its two invariants are searched over short sequences and
 * never proved; each `sometimes` rule says only that one sequence records that act's event.
 *
 * @see {@link AccessHandlers} for the projection and query handlers a host must provide
 * @category models
 */
export class Access extends Domain.Model(
  "Access",
  {
    aggregates: [Organization, Member, MemberAccount],
    decisions: [Founding, AddingMember, ChangingRole, RemovingMember],
    views: [OrganizationRecord],
    projections: [MemberRows],
    queries: [People, AuditTrail],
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
 * The ports the model's own blocks may require when their Layers are built: where `MemberRows` writes the people
 * (`MemberRowStore`), where `People` reads them (`PeopleList`), and where `AuditTrail` reads the lines
 * (`AuditTrailStore`). A host gives these; the model gives the rest (its aggregates and decisions) itself. The HTTP
 * handlers that stay have their own ports, `AccessPorts` in `Access.ports.ts`, checked by `handlersOf`.
 *
 * @category services
 */
export type AccessModelPorts = MemberRowStore | PeopleList | AuditTrailStore

/**
 * What `Access.layer` asks of its handlers: the `toLayer` of its projection and of each query, read from the model
 * itself, so a block added to `Access` and not to `AccessHandlers` is a type error there.
 *
 * @category services
 */
export type AccessHandled =
  typeof Access extends Model.ModelClass<string, infer _Provided, infer Handled, infer _Parts> ? Handled : never

/**
 * What `Access.layer` gives the handlers while they are built: a client of each aggregate and decision, and a host of
 * the projection and each query.
 *
 * @category services
 */
export type AccessHosted =
  typeof Access extends Model.ModelClass<string, infer Provided, infer _Handled, infer _Parts> ? Provided : never

/**
 * What the model's blocks need to be hosted, merged: the writer of `MemberRows` and the handlers of `People` and
 * `AuditTrail`. Its type is the check: `Access.layer` leaves what its handlers require free, so a handler that yields
 * a service outside `AccessModelPorts` and the model's own blocks (a driver, SQL, another context's service) does not
 * type-check here.
 *
 * @see {@link AccessModelPorts} for the stores needed to run the handlers
 * @category layers
 */
export const AccessHandlers: Layer.Layer<AccessHandled, never, AccessModelPorts | AccessHosted> = Layer.mergeAll(
  MemberRowsLive,
  PeopleLive,
  AuditTrailLive
)
