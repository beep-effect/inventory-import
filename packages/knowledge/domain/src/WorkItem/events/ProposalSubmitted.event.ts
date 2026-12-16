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
import { evolveOpen } from "../Ruling.rules.ts"
import { Published, Unpublished, WorkItemState } from "../WorkItem.state.ts"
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
 * Store the pending proposal with the submission time from its envelope.
 *
 * @category combinators
 */
export const evolve = evolveOpen<Event>(({ state, event, at }) => {
  const proposal = Proposal.make(Struct.assign(event.proposal, { submittedAt: at }))
  const challenges = Proposer.guards.Recheck(proposal.proposer)
    ? A.append(state.challenges, proposal.proposer)
    : state.challenges
  const update = { pending: HashMap.set(state.pending, proposal.proposalId, proposal), challenges }
  return WorkItemState.guards.Published(state)
    ? Published.make(Struct.assign(state, update))
    : Unpublished.make(
        Struct.assign(state, {
          ...update,
          organizationId: O.some(event.organizationId),
          item: O.some(proposal.item)
        })
      )
})
