/**
 * Whether the access model holds an organization as founded, kept per organization and read by the site's
 * server: the switch that sends an organization's people writes to the model once it is founded and keeps every
 * other organization on today's path. It is the organization's own state, folded by each event's own `evolve`,
 * so the view and the {@link Organization} aggregate cannot come to read an event differently; an Api never
 * serves an aggregate, and this is the one read of it the site has. The one thing not to break: it is served on
 * the server's Api only, which no browser reaches, so it needs no session and tells a page nothing.
 *
 * **Details**
 *
 * decision: 2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { Organization } from "./Organization.aggregate.ts"
import * as OrganizationState from "./Organization.state.ts"
import * as JoinCounted from "./events/JoinCounted.event.ts"
import * as LeaveCounted from "./events/LeaveCounted.event.ts"
import * as OrganizationFounded from "./events/OrganizationFounded.event.ts"
import * as RoleChangeCounted from "./events/RoleChangeCounted.event.ts"

/**
 * Whether an organization was founded in the access model, and how many of its members are admins
 *
 * **Details**
 *
 * One organization's state, as the site's server reads it before an add, a change of role or a removal.
 * {@link OrganizationState.Unfounded} keeps the organization on today's path. {@link OrganizationState.Founded}
 * sends the act to the model. A key with no founding event reads the initial state, `Unfounded`.
 *
 * **Gotchas**
 *
 * It has no middleware, so no `validate`: it is listed on `AccessServerApi` alone, which only the site's own code
 * reaches over the service binding.
 *
 * @category models
 */
export class OrganizationRecord extends Domain.View(
  "OrganizationRecord",
  {
    from: [Organization],
    key: Organization,
    state: OrganizationState.State,
    initial: OrganizationState.Unfounded.make({}),
    evolve: {
      OrganizationFounded: OrganizationFounded.evolve,
      JoinCounted: JoinCounted.evolve,
      RoleChangeCounted: RoleChangeCounted.evolve,
      LeaveCounted: LeaveCounted.evolve
    },
    // The library's count of changes to what the view computes, 0 by default (`@alchemy.run/domain/src/View.ts:260`).
    // The view has never been deployed, so nothing is rebuilt from an earlier version. Once a deploy is kept, raise it
    // with any change to what the view computes: an event's `evolve`, the organization's state, or the events it reads.
    version: 0
  },
  $I.named("OrganizationRecord", {
    description: "Whether an organization was founded in the access model, and how many of its members are admins"
  })
) {}
