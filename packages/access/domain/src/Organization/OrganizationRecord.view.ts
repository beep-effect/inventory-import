/**
 * The site's server can read this view to check whether the access model has founded an organization.
 *
 * **Details**
 *
 * The view uses the same event handlers as the {@link Organization} aggregate. The server can check whether
 * the organization has been founded without exposing the aggregate to a browser or requiring a user session.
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
import * as OrganizationLeft from "./events/OrganizationLeft.event.ts"
import * as RoleChangeCounted from "./events/RoleChangeCounted.event.ts"

/**
 * Whether an organization was founded in the access model, and how many of its members are admins
 *
 * **Details**
 *
 * When the membership projection has already written rows for the organization, `peopleFounded`
 * selects the access model without reading this view. Otherwise, it checks the organization's record.
 * {@link OrganizationState.Founded} sends membership changes to the model. Without a founding event,
 * the view starts in {@link OrganizationState.Unfounded} and the site uses its existing membership store.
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
      OrganizationLeft: OrganizationLeft.evolve,
      OrganizationFounded: OrganizationFounded.evolve,
      JoinCounted: JoinCounted.evolve,
      RoleChangeCounted: RoleChangeCounted.evolve,
      LeaveCounted: LeaveCounted.evolve
    },
    // The library's count of changes to what the view computes, 0 by default (`@alchemy.run/domain/src/View.ts:260`).
    // The view has never been deployed, so nothing is rebuilt from an earlier version. Once a deploy is kept, raise it
    // with any change to what the view computes: an event's `evolve`, the organization's state, or the events it reads.
    version: 1
  },
  $I.named("OrganizationRecord", {
    description: "Whether an organization was founded in the access model, and how many of its members are admins"
  })
) {}
