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
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import type { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { nextHead, recorded, review } from "../Ruling.rules.ts"
import * as Rejection from "../WorkItem.rejection.ts"
import type { WorkItemState } from "../WorkItem.state.ts"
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
  const { keyId, proposal } = yield* review({ state, cmd, commandId: ctx.commandId })
  if (!probesStillHold({ submitted: proposal.probes, fresh: cmd.probes }))
    return yield* Rejection.ProbeDoesNotHold.make({})
  const version = Version.make({
    ...Struct.pick(proposal, ["proposalId", "state", "reason", "validFrom", "correction", "support", "proposer"]),
    probes: cmd.probes,
    revision: nextHead(state),
    recordedAt: recorded(state)(ctx.now),
    ruledBy: cmd.ruler.memberId,
    signedWith: keyId
  })
  const duplicates = state.pending.pipe(HashMap.values, A.filter(matchingClaims(proposal)))
  const closed = A.map(duplicates, (other) =>
    ProposalRejected.Event.make({
      proposalId: other.proposalId,
      origin: RejectionOrigin.cases.AlreadyPublished.make({ acceptedProposalId: cmd.proposalId })
    })
  )
  return [
    ProposalAccepted.Event.make(Struct.pick(cmd, ["proposalId", "ruler", "openedAt"])),
    PublicationVersionPublished.Event.make({ organizationId: cmd.organizationId, item: cmd.item, version }),
    ...closed
  ]
})
