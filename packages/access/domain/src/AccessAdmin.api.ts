/**
 * What an operator may send to the access model: the founding of an organization. The model's Worker serves it at
 * `/access/admin`, behind `AdminSession`, and the site forwards only a named operator's own session to it.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Access } from "./Access.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What an operator may send to the access model: found an organization with its first admin
 *
 * **Details**
 *
 * Every kind it does not name is listed empty, because a kind left out is served whole.
 *
 * @category models
 */
export class AccessAdminApi extends Domain.Api(
  "AccessAdminApi",
  {
    model: Access,
    commands: ["FoundOrganization"],
    views: [],
    streams: [],
    queries: []
  },
  $I.named("AccessAdminApi", {
    description: "What an operator may send to the access model: found an organization with its first admin"
  })
) {}
