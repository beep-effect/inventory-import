/**
 * Submit evidence for a claim about a numbered step.
 *
 * @packageDocumentation
 */

import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"

import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import * as Rejection from "../WorkItem.rejection.ts"
import * as ProposalSubmitted from "../events/ProposalSubmitted.event.ts"
import { Proposal } from "../values/Proposal.value.ts"

/**
 * Submit evidence for a claim about a numbered step.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "SubmitProposal",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
      ...Struct.omit(Proposal.fields, ["digest", "submittedAt"])
    },
    events: [ProposalSubmitted.Event],
    rejects: [
      Rejection.NotPermitted,
      Rejection.WorkItemWithdrawn,
      Rejection.HeadMoved,
      Rejection.ProposalIdTaken,
      Rejection.NothingToCorrect,
      Rejection.CorrectionMissing,
      Rejection.StartsTooEarly,
      Rejection.RefutesUnknownVersion,
      Rejection.NeedsProbe,
      Rejection.ProbeNotForThisBlocker,
      Rejection.ProbeDoesNotHold,
      Rejection.AlreadyChallenged
    ],
    reply: {
      proposalId: ProposalId.annotateKey({ description: "Submitted identifier." }),
      digest: Digest.annotateKey({ description: "Canonical claim digest." })
    }
  },
  $I.named("SubmitProposal", { description: "Submit evidence for a claim about a numbered step." })
) {}
