/**
 * One organization as its own instance, keyed by its id: whether it was founded, and how many of its members are
 * admins. It decides nothing alone: `Founding`, `AddingMember`, `ChangingRole` and `RemovingMember` record its events
 * beside the member's. {@link OrganizationState.AnOrganizationKeepsAnAdmin} checks that a founded organization
 * always keeps at least one admin.
 *
 * **Details**
 *
 * Verify reads the code of the files listed here, not only their types: the `.event.ts` evolves, the `.transition.ts`
 * rules and the `.state.ts` cases. The state is the union itself, not a suspended one, because the prover reads the
 * state's schema as it is written.
 *
 * Each event updates {@link OrganizationState.State}. It records the administrator count carried by a founded
 * organization.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import * as OrganizationState from "./Organization.state.ts"
import { AFoundedOrganizationStaysFounded } from "./Organization.transition.ts"
import * as JoinCounted from "./events/JoinCounted.event.ts"
import * as LeaveCounted from "./events/LeaveCounted.event.ts"
import * as OrganizationFounded from "./events/OrganizationFounded.event.ts"
import * as RoleChangeCounted from "./events/RoleChangeCounted.event.ts"

/**
 * One organization: whether it was founded, and how many of its members are admins
 *
 * **Details**
 *
 * The {@link OrganizationState.State} records whether the organization was founded and tracks its admin count.
 * It has no command of its own, so the rules of who may change it are rules of the decisions that record on it.
 *
 * @category models
 */
export class Organization extends Domain.Aggregate(
  "Organization",
  {
    id: OrganizationId,
    state: OrganizationState.State,
    initial: OrganizationState.Unfounded.make({}),
    invariants: { AnOrganizationKeepsAnAdmin: OrganizationState.AnOrganizationKeepsAnAdmin },
    transitions: { AFoundedOrganizationStaysFounded },
    events: [OrganizationFounded.Event, JoinCounted.Event, RoleChangeCounted.Event, LeaveCounted.Event],
    evolve: {
      OrganizationFounded: OrganizationFounded.evolve,
      JoinCounted: JoinCounted.evolve,
      RoleChangeCounted: RoleChangeCounted.evolve,
      LeaveCounted: LeaveCounted.evolve
    }
  },
  $I.named("Organization", {
    description: "One organization: whether it was founded, and how many of its members are admins"
  })
) {}
