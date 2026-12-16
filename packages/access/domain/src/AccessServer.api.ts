/**
 * What the site's server may send to the access model: the add of a person, after it found their account by the email
 * typed. Declared, not served yet.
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
 * Meant to be reached only through the service binding, once served: a browser never sends an add, because only the
 * site's server can find an account by its email. Every kind it does not name is listed empty, because a kind left
 * out is served whole.
 *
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
