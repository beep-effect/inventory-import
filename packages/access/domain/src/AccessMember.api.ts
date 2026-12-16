/**
 * What a member's screen may send to the access model: an admin's change of a role and removal of a member. Declared,
 * not served yet.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Access } from "./Access.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What a member's screen may send to the access model: change a role, remove a member
 *
 * **Details**
 *
 * Every kind it does not name is listed empty, because a kind left out is served whole.
 *
 * @category models
 */
export class AccessMemberApi extends Domain.Api(
  "AccessMemberApi",
  {
    model: Access,
    commands: ["ChangeRole", "RemoveMember"],
    views: [],
    streams: [],
    queries: []
  },
  $I.named("AccessMemberApi", {
    description: "What a member's screen may send to the access model: change a role, remove a member"
  })
) {}
