/**
 * A sender submitted a supported claim.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { evolveOpen, reviewOf } from "../Ruling.rules.ts"
import type { WorkItemState } from "../WorkItem.state.ts"
import { Published, Unpublished, WorkItemStatus } from "../WorkItem.state.ts"
import { Proposal } from "../values/Proposal.value.ts"
import { Proposer } from "../values/Proposer.value.ts"

/**
 * A sender submitted a supported claim.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ProposalSubmitted",
  {
    organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
    proposal: Proposal.annotateKey({ description: "Claim with its computed digest." })
  },
  $I.named("ProposalSubmitted", { description: "A sender submitted a supported claim." })
) {}

/**
 * Extend the challenge history only for a recheck.
 *
 * @category combinators
 */
export const rememberChallenge = ({
  challenges,
  proposer
}: {
  readonly challenges: WorkItemState["challenges"]
  readonly proposer: Proposer
}) => (Proposer.guards.Recheck(proposer) ? A.append(challenges, proposer) : challenges)

/**
 * Index a new proposal for its later review.
 *
 * @category combinators
 */
export const addPending = ({
  pending,
  proposal
}: {
  readonly pending: Published["pending"]
  readonly proposal: Proposal
}) => HashMap.set(pending, proposal.proposalId, proposal)

/**
 * Store the pending proposal with the submission time from its envelope.
 *
 * @category combinators
 */
export const evolve = evolveOpen<Event>(({ state, event, at }) => {
  const proposal = Proposal.make(Struct.assign(event.proposal, { submittedAt: at }))
  const challenges = rememberChallenge({ challenges: state.challenges, proposer: proposal.proposer })
  const review = reviewOf(state)
  const pending = addPending({ pending: review.pending, proposal })
  return state.status === WorkItemStatus.Enum.Published
    ? Published.make(Struct.assign(state, { pending, challenges }))
    : Unpublished.make({
        head: state.head,
        lastRecordedAt: state.lastRecordedAt,
        challenges,
        pending: O.some(pending),
        ruled: O.some(review.ruled),
        organizationId: O.some(event.organizationId),
        item: O.some(proposal.item)
      })
})
