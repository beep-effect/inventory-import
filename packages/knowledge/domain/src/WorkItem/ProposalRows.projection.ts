/**
 * Track proposal outcomes, head changes and withdrawals per step.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"

import { Invariant } from "@inventory/kernel/Invariant"

import { $I } from "../internal/identity.ts"
import { writeBatch } from "../internal/rowStore.ts"
import type { ReviewRow, ReviewStream } from "./ProposalRows.port.ts"
import { ProposalRows } from "./ProposalRows.port.ts"
import { WorkItem } from "./WorkItem.aggregate.ts"
import * as ProposalAccepted from "./events/ProposalAccepted.event.ts"
import * as ProposalRejected from "./events/ProposalRejected.event.ts"
import * as ProposalSubmitted from "./events/ProposalSubmitted.event.ts"
import * as PublicationVersionPublished from "./events/PublicationVersionPublished.event.ts"
import * as PublicationWithdrawn from "./events/PublicationWithdrawn.event.ts"
import { Proposal } from "./values/Proposal.value.ts"

/**
 * Track proposal outcomes, head changes and withdrawals per step.
 *
 * @category models
 */
export class ProposalRowsProjection extends Domain.Projection(
  "ProposalRowsProjection",
  {
    from: [WorkItem],
    key: WorkItem,
    on: [
      ProposalSubmitted.Event,
      ProposalAccepted.Event,
      ProposalRejected.Event,
      PublicationVersionPublished.Event,
      PublicationWithdrawn.Event
    ]
  },
  $I.named("ProposalRowsProjection", { description: "Track proposal outcomes, head changes and withdrawals per step." })
) {}
type Input = Projection.InputOf<typeof ProposalRowsProjection>
const change =
  ({ event, envelope }: Input) =>
  (previous: O.Option<ReviewStream>): ReviewStream => {
    if (S.is(ProposalSubmitted.Event)(event)) {
      const proposal = Proposal.make(Struct.assign(event.proposal, { submittedAt: envelope.at }))
      const row: ReviewRow = { proposal, status: "Pending", returnReason: O.none(), ruling: O.none() }
      const stream: ReviewStream = O.isSome(previous)
        ? previous.value
        : {
            organizationId: event.organizationId,
            head: proposal.head,
            withdrawnAt: O.none(),
            proposals: HashMap.empty()
          }
      return { ...stream, proposals: HashMap.set(stream.proposals, proposal.proposalId, row) }
    }
    const stream = O.getOrThrowWith(previous, () =>
      Invariant.make({ message: "A review event preceded the first submission" })
    )
    if (S.is(PublicationWithdrawn.Event)(event))
      return { ...stream, withdrawnAt: O.some(envelope.at), head: event.withdrawal.revision }
    if (S.is(PublicationVersionPublished.Event)(event)) return { ...stream, head: event.version.revision }
    const reason = S.is(ProposalRejected.Event)(event) ? O.some(event.returnReason) : O.none()
    return {
      ...stream,
      proposals: HashMap.modify(stream.proposals, event.proposalId, (row): ReviewRow => ({
        ...row,
        status: O.isSome(reason) ? "Rejected" : "Accepted",
        returnReason: reason,
        ruling: O.some({ openedAt: event.openedAt, at: envelope.at })
      }))
    }
  }

/**
 * Apply each event once in stream order.
 *
 * @category layers
 */
export const ProposalRowsLive = ProposalRowsProjection.toLayer(
  Effect.gen(function* () {
    const store = yield* ProposalRows
    return writeBatch(store)(change)
  })
)
