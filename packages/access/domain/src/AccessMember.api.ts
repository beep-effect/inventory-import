/**
 * What a member's screen may send to the {@link Access} model and read from it: an admin's change of a role and
 * removal of a member, and the organization's people and audit trail. Served by the model's Worker at its own
 * address; no page reaches it yet.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Access } from "./Access.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What a member's screen may ask of the access model: change a role, remove a member, read its people and its trail
 *
 * **Details**
 *
 * Every kind it does not name is listed empty, because a kind left out is served whole.
 *
 * @see {@link Access} for the model that handles changing roles and removing members
 * @category models
 */
export class AccessMemberApi extends Domain.Api(
  "AccessMemberApi",
  {
    model: Access,
    commands: ["ChangeRole", "RemoveMember"],
    views: [],
    streams: [],
    queries: ["People", "AuditTrail"]
  },
  $I.named("AccessMemberApi", {
    description:
      "What a member's screen may ask of the access model: change a role, remove a member, read its people and its trail"
  })
) {}
