/**
 * Change a member's role: what its decision decides of it.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { Session } from "../../Actor/Session.middleware.ts"
import * as RoleChanged from "../../Member/events/RoleChanged.event.ts"
import * as RoleChangeCounted from "../../Organization/events/RoleChangeCounted.event.ts"
import { $I } from "../../internal/identity.ts"
import { LastAdmin, NotPermitted, OperatorNotPermitted, PersonNotFound } from "../Membership.rejection.ts"

/**
 * Change a member's role, as an admin of their organization
 *
 * **Details**
 *
 * `by` is the sender's own member id, so the decision can read the sender's record; it is refused unless it is the
 * person acting.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "ChangeRole",
  {
    middleware: [Session],
    input: { organizationId: OrganizationId, memberId: MemberId, by: MemberId, role: Role },
    events: [RoleChanged.Event, RoleChangeCounted.Event],
    rejects: [NotPermitted, OperatorNotPermitted, PersonNotFound, LastAdmin]
  },
  $I.named("ChangeRole", { description: "Change a member's role, as an admin of their organization" })
) {}
