/**
 * Record a confirmed departure before erasing each history. The host checks the typed slug against
 * the authority and locks the organization before it supplies the operator. Never copy the slug into history.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"

import { AdminSession } from "../../Actor/AdminSession.middleware.ts"
import { CurrentOperator } from "../../Actor/Operator.context.ts"
import { $I } from "../../internal/identity.ts"
import * as OrganizationLeft from "../events/OrganizationLeft.event.ts"

/**
 * Record that an organization has left
 *
 * **Details**
 *
 * Only the operator coordinator sends this command. A stored organization can predate the model.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RemoveOrganization",
  {
    middleware: [AdminSession],
    input: { organizationId: OrganizationId },
    events: [OrganizationLeft.Event]
  },
  $I.named("RemoveOrganization", { description: "Record that an organization has left" })
) {}

/**
 * The host has matched the organization's slug, including for a pre-model organization.
 *
 * @category programs
 */
export const decide = Effect.fn("RemoveOrganization.decide")(function* (): Effect.fn.Return<
  ReadonlyArray<OrganizationLeft.Event>,
  never,
  CurrentOperator
> {
  const operator = yield* CurrentOperator
  return [OrganizationLeft.Event.make({ by: operator.userId })]
})
