/**
 * What the site's server may send to the access model and read from it: the add of a person, after it found their
 * account by the email typed, and whether an organization was founded, which decides whether its people writes go to
 * the model. Served by the model's Worker at its own address, reached only over the service binding.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Access } from "./Access.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * Private service-binding operation that accepts a demo grant for verification against the completed-claim ledger.
 *
 * @category constants
 */
export const demoFoundingPath = "/access/server/demo-founding"

/**
 * What the site's server may send to the access model: add a person as a member, and read whether an organization was
 * founded
 *
 * **Details**
 *
 * Reached only through the service binding: a browser never sends an add, because only the site's server can find an
 * account by its email, and never reads `OrganizationRecord`, which has no session in front of it. Every kind it does
 * not name is listed empty, because a kind left out is served whole.
 *
 * @category models
 */
export class AccessServerApi extends Domain.Api(
  "AccessServerApi",
  {
    model: Access,
    commands: ["AddMember"],
    views: ["OrganizationRecord"],
    streams: [],
    queries: []
  },
  $I.named("AccessServerApi", {
    description:
      "What the site's server may send to the access model: add a person as a member, and read whether an organization was founded"
  })
) {}
