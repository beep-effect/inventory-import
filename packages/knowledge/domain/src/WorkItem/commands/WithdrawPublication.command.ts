/**
 * Withdraw the publication at the reviewed revision.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import * as Rejection from "../WorkItem.rejection.ts"
import * as PublicationWithdrawn from "../events/PublicationWithdrawn.event.ts"
import { Proposal } from "../values/Proposal.value.ts"
import { Ruler } from "../values/Ruler.value.ts"

/**
 * Withdraw the publication at the reviewed revision.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "WithdrawPublication",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
      item: Proposal.fields.item,
      head: Proposal.fields.head,
      ruler: Ruler.annotateKey({ description: "Administrator signing this decision." }),
      openedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the review began." })
    },
    events: [PublicationWithdrawn.Event],
    rejects: [
      Rejection.NotPermitted,
      Rejection.WorkItemWithdrawn,
      Rejection.HeadMoved,
      Rejection.NotSigned,
      Rejection.NothingPublished
    ],
    reply: { head: Revision.annotateKey({ description: "Head after the decision." }) }
  },
  $I.named("WithdrawPublication", { description: "Withdraw the publication at the reviewed revision." })
) {}
