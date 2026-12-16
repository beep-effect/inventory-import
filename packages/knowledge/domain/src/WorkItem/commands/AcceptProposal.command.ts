/**
 * Accept and publish a reviewed proposal.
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
import * as ProposalAccepted from "../events/ProposalAccepted.event.ts"
import * as PublicationVersionPublished from "../events/PublicationVersionPublished.event.ts"
import { Proposal } from "../values/Proposal.value.ts"
import { Ruler } from "../values/Ruler.value.ts"

/**
 * Accept and publish a reviewed proposal.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "AcceptProposal",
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
      probes: Proposal.fields.probes
    },
    events: [ProposalAccepted.Event, PublicationVersionPublished.Event],
    rejects: [
      Rejection.NotPermitted,
      Rejection.WorkItemWithdrawn,
      Rejection.HeadMoved,
      Rejection.NotSigned,
      Rejection.ProposalNotFound,
      Rejection.NotPending,
      Rejection.DigestChanged,
      Rejection.ProbeDoesNotHold
    ],
    reply: { head: Revision.annotateKey({ description: "Head after the decision." }) }
  },
  $I.named("AcceptProposal", { description: "Accept and publish a reviewed proposal." })
) {}
