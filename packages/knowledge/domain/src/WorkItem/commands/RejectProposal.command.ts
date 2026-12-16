/**
 * Return a reviewed proposal with a reason.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import * as Rejection from "../WorkItem.rejection.ts"
import * as ProposalRejected from "../events/ProposalRejected.event.ts"
import { Proposal } from "../values/Proposal.value.ts"
import { Ruler } from "../values/Ruler.value.ts"

/**
 * Return a reviewed proposal with a reason.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RejectProposal",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
      item: Proposal.fields.item,
      head: Proposal.fields.head,
      ruler: Ruler.annotateKey({ description: "Administrator signing this decision." }),
      openedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the review began." }),
      proposalId: Proposal.fields.proposalId,
      digest: Proposal.fields.digest,
      returnReason: ReturnReason.annotateKey({ description: "Reason for returning the claim." })
    },
    events: [ProposalRejected.Event],
    rejects: [
      Rejection.NotPermitted,
      Rejection.WorkItemWithdrawn,
      Rejection.HeadMoved,
      Rejection.NotSigned,
      Rejection.ProposalNotFound,
      Rejection.NotPending,
      Rejection.DigestChanged
    ],
    reply: { head: Revision.annotateKey({ description: "Head after the decision." }) }
  },
  $I.named("RejectProposal", { description: "Return a reviewed proposal with a reason." })
) {}
