/**
 * Remove a member from their organization: what its decision decides of it.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { Session } from "../../Actor/Session.middleware.ts"
import * as MemberRemoved from "../../Member/events/MemberRemoved.event.ts"
import * as LeaveCounted from "../../Organization/events/LeaveCounted.event.ts"
import { $I } from "../../internal/identity.ts"
import { LastAdmin, NotPermitted, OperatorNotPermitted, PersonNotFound } from "../Membership.rejection.ts"

/**
 * Remove a member from their organization, as an admin of it
 *
 * **Details**
 *
 * The member is marked removed and their events are kept. `by` is the sender's own member id, so the decision can
 * read the sender's record; it is refused unless it is the person acting.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RemoveMember",
  {
    middleware: [Session],
    input: { organizationId: OrganizationId, memberId: MemberId, by: MemberId },
    events: [MemberRemoved.Event, LeaveCounted.Event],
    rejects: [NotPermitted, OperatorNotPermitted, PersonNotFound, LastAdmin]
  },
  $I.named("RemoveMember", { description: "Remove a member from their organization, as an admin of it" })
) {}
