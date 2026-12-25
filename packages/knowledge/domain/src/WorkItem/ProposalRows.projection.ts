/**
 * Track proposal outcomes, head changes and withdrawals per step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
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
import { settledIds } from "./Ruling.rules.ts"
import { WorkItem } from "./WorkItem.aggregate.ts"
import * as ProposalAccepted from "./events/ProposalAccepted.event.ts"
import * as ProposalRejected from "./events/ProposalRejected.event.ts"
import * as ProposalSubmitted from "./events/ProposalSubmitted.event.ts"
import * as PublicationVersionPublished from "./events/PublicationVersionPublished.event.ts"
import * as PublicationWithdrawn from "./events/PublicationWithdrawn.event.ts"
import { Proposal } from "./values/Proposal.value.ts"
import { RejectionOrigin } from "./values/RejectionOrigin.value.ts"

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

const ProposalRowsEvent = S.Union(ProposalRowsProjection.definition.on).pipe(S.toTaggedUnion("_tag"))

const outcome = (
  event: ProposalAccepted.Event | ProposalRejected.Event
): Pick<ReviewRow, "status" | "returnReason"> & { readonly openedAt: O.Option<DateTime.Utc> } => {
  if (ProposalRowsEvent.guards.ProposalAccepted(event))
    return { status: "Accepted", returnReason: O.none(), openedAt: O.some(event.openedAt) }
  return RejectionOrigin.match(event.origin, {
    Reviewed: (review) => ({
      status: "Rejected" as const,
      returnReason: O.some(review.returnReason),
      openedAt: O.some(review.openedAt)
    }),
    AlreadyPublished: () => ({
      status: "Rejected" as const,
      returnReason: O.some("AlreadyPublished" as const),
      openedAt: O.none<DateTime.Utc>()
    })
  })
}

type Input = Projection.InputOf<typeof ProposalRowsProjection>
const change =
  ({ event, envelope }: Input) =>
  (previous: O.Option<ReviewStream>): ReviewStream => {
    if (ProposalRowsEvent.guards.ProposalSubmitted(event)) {
      const proposal = Proposal.make(Struct.assign(event.proposal, { submittedAt: envelope.at }))
      const row: ReviewRow = {
        proposal,
        status: "Pending",
        returnReason: O.none(),
        settledAt: O.none(),
        ruling: O.none()
      }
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
    if (ProposalRowsEvent.guards.PublicationWithdrawn(event))
      return { ...stream, withdrawnAt: O.some(envelope.at), head: event.withdrawal.revision }
    if (ProposalRowsEvent.guards.PublicationVersionPublished(event)) return { ...stream, head: event.version.revision }
    const { status, returnReason, openedAt } = outcome(event)
    return {
      ...stream,
      proposals: A.reduce(settledIds(event), stream.proposals, (rows, id) =>
        HashMap.modify(rows, id, (row): ReviewRow => ({
          ...row,
          status,
          returnReason,
          settledAt: O.some(envelope.at),
          ruling: O.map(openedAt, (start) => ({ openedAt: start, at: envelope.at }))
        }))
      )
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
    // Organization departure sweeps the rows and markers together after every model has settled.
    return { write: writeBatch(store)(change), rewrite: () => Effect.void }
  })
)
