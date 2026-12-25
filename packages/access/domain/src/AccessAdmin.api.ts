/**
 * An operator can found an organization through the {@link Access} model. The Worker serves `/access/admin` behind
 * `AdminSession`. The site forwards only a named operator's own session.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Access } from "./Access.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What an operator may send to the access model: found an organization with its first admin or record its departure
 *
 * **Details**
 *
 * Every kind it does not name is listed empty, because a kind left out is served whole.
 *
 * @see {@link Access} for the model that handles founding an organization
 * @category models
 */
export class AccessAdminApi extends Domain.Api(
  "AccessAdminApi",
  {
    model: Access,
    commands: ["FoundOrganization", "RemoveOrganization"],
    views: [],
    streams: [],
    queries: []
  },
  $I.named("AccessAdminApi", {
    description:
      "What an operator may send to the access model: found an organization with its first admin or record its departure"
  })
) {}
