/**
 * Accept and publish a reviewed proposal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import type { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import type { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { eligibleClearance } from "../Correction.rules.ts"
import { nextHead, proposalField, recorded, review, reviewOf } from "../Ruling.rules.ts"
import * as Rejection from "../WorkItem.rejection.ts"
import type { Published, WorkItemState } from "../WorkItem.state.ts"
import * as ProposalAccepted from "../events/ProposalAccepted.event.ts"
import * as ProposalRejected from "../events/ProposalRejected.event.ts"
import * as PublicationVersionPublished from "../events/PublicationVersionPublished.event.ts"
import { Proposal } from "../values/Proposal.value.ts"
import { RejectionOrigin } from "../values/RejectionOrigin.value.ts"
import { Ruler } from "../values/Ruler.value.ts"
import { Version } from "../values/Version.value.ts"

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
    events: [ProposalAccepted.Event, PublicationVersionPublished.Event, ProposalRejected.Event],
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

const matchingClaims = (proposal: Proposal) => (candidate: Proposal) =>
  candidate.proposalId !== proposal.proposalId &&
  candidate.state === proposal.state &&
  Eq.equals(candidate.reason, proposal.reason)

/**
 * Gather the other claims settled by this publication in pending-map order.
 *
 * @category getters
 */
export const matchingIds = ({
  pending,
  proposal
}: {
  readonly pending: Published["pending"]
  readonly proposal: Proposal
}) =>
  pending.pipe(
    HashMap.values,
    A.filter(matchingClaims(proposal)),
    A.map((other) => other.proposalId)
  )

/**
 * The first duplicate occupies the original event field.
 *
 * @category getters
 */
export const firstDuplicate = (ids: ReadonlyArray<ProposalId>) => A.head(ids)

/**
 * Omit the extra field when only one proposal is closed.
 *
 * @category getters
 */
export const otherDuplicates = (ids: ReadonlyArray<ProposalId>) => {
  const rest = A.drop(ids, 1)
  return A.isReadonlyArrayNonEmpty(rest) ? O.some(rest) : O.none()
}

/**
 * Require exactly the submitted probe definitions, each with a fresh holding answer.
 *
 * @category predicates
 */
export const probesStillHold = ({
  submitted,
  fresh
}: {
  readonly submitted: Proposal["probes"]
  readonly fresh: Command["probes"]
}): boolean =>
  A.every(fresh, (p) => p.answer === "Holds" && A.some(submitted, (original) => Eq.equals(p.probe, original.probe))) &&
  A.every(submitted, (p) => A.some(fresh, (q) => Eq.equals(p.probe, q.probe)))

/**
 * Publish the reviewed claim only when the fresh probes still hold.
 *
 * @category combinators
 */
export const decide = Effect.fn("WorkItem.AcceptProposal")(function* ({
  state,
  cmd,
  ctx
}: {
  readonly state: WorkItemState
  readonly cmd: Command
  readonly ctx: { readonly commandId: string; readonly now: DateTime.Utc }
}): Effect.fn.Return<
  ReadonlyArray<ProposalAccepted.Event | PublicationVersionPublished.Event | ProposalRejected.Event>,
  InstanceType<(typeof Command.rejects)[number]>,
  CurrentActor
> {
  const { keyId, proposal } = yield* review({ state, cmd, commandId: ctx.commandId, ruling: "Accept" })
  if (!eligibleClearance({ state, claim: proposal, reviewer: O.some(cmd.ruler.memberId) }))
    return yield* Rejection.NotPermitted.make({})
  if (!probesStillHold({ submitted: proposalField({ proposal, key: "probes" }), fresh: cmd.probes }))
    return yield* Rejection.ProbeDoesNotHold.make({})
  const version = Version.make({
    proposalId: proposalField({ proposal, key: "proposalId" }),
    state: proposalField({ proposal, key: "state" }),
    reason: proposalField({ proposal, key: "reason" }),
    validFrom: proposalField({ proposal, key: "validFrom" }),
    correction: proposalField({ proposal, key: "correction" }),
    support: proposalField({ proposal, key: "support" }),
    proposer: proposalField({ proposal, key: "proposer" }),
    probes: cmd.probes,
    revision: nextHead(state),
    recordedAt: recorded(state)(ctx.now),
    ruledBy: cmd.ruler.memberId,
    signedWith: keyId
  })
  const duplicates = matchingIds({ pending: reviewOf(state).pending, proposal })
  const accepted = ProposalAccepted.Event.make({ proposalId: cmd.proposalId, ruler: cmd.ruler, openedAt: cmd.openedAt })
  const published = PublicationVersionPublished.Event.make({
    organizationId: cmd.organizationId,
    item: cmd.item,
    version
  })
  return O.match(firstDuplicate(duplicates), {
    onNone: () => [accepted, published],
    onSome: (proposalId) => [
      accepted,
      published,
      ProposalRejected.Event.make({
        proposalId,
        origin: RejectionOrigin.cases.AlreadyPublished.make({
          acceptedProposalId: cmd.proposalId,
          additionalProposalIds: otherDuplicates(duplicates)
        })
      })
    ]
  })
})
