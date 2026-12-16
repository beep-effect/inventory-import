/**
 * What the site's server may send to the {@link Access} model: the add of a person, after it found their account by
 * the email typed. Served by the model's Worker at its own address, reached only over the service binding; nothing
 * sends to it yet.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Access } from "./Access.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the site's server may send to the access model: add a person as a member
 *
 * **Details**
 *
 * Reached only through the service binding: a browser never sends an add, because only the site's server can find an
 * account by its email. Every kind it does not name is listed empty, because a kind left
 * out is served whole.
 *
 * @see {@link Access} for the model that handles adding members from the server
 * @category models
 */
export class AccessServerApi extends Domain.Api(
  "AccessServerApi",
  {
    model: Access,
    commands: ["AddMember"],
    views: [],
    streams: [],
    queries: []
  },
  $I.named("AccessServerApi", {
    description: "What the site's server may send to the access model: add a person as a member"
  })
) {}
