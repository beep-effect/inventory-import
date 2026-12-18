/**
 * One proposal waiting for a ruling, with the digests a reviewer signs to accept or return it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import * as Domain from "@alchemy.run/domain"

import type { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Authorship } from "@inventory/knowledge-contract/values/Authorship.value"
import type { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import type { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { RulingToSign } from "@inventory/knowledge-contract/values/RulingToSign.value"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { expectedRulingDigest } from "./Digest.rules.ts"
import { ProposalRows } from "./ProposalRows.port.ts"
import { ProposalRowsProjection } from "./ProposalRows.projection.ts"
import { pendingOf, reviewer } from "./Reading.rules.ts"
import { NotPermitted } from "./WorkItem.rejection.ts"
import { Proposal } from "./values/Proposal.value.ts"

/**
 * One proposal waiting for a ruling, with the digests a reviewer signs to accept or return it.
 *
 * @category models
 */
export class GetPendingProposal extends Domain.Query(
  "GetPendingProposal",
  {
    input: { proposalId: Proposal.fields.proposalId },
    success: PendingProposalAnswer,
    middleware: [Session],
    rejects: [NotPermitted, StorageUnavailable],
    waitsFor: [ProposalRowsProjection]
  },
  $I.named("GetPendingProposal", {
    description: "One proposal waiting for a ruling, with the digests a reviewer signs to accept or return it."
  })
) {}

/** A ruling of `ruling` kind on `proposal` at `head`, kept under `commandId`, with the digest its passkey signs. */
const rulingOf = Effect.fnUntraced(function* (call: {
  readonly ruling: "Accept" | "Reject"
  readonly commandId: string
  readonly organizationId: OrganizationId
  readonly proposal: Proposal
  readonly head: Revision
}): Effect.fn.Return<RulingToSign> {
  const digest: O.Option<Digest> = expectedRulingDigest({
    organizationId: call.organizationId,
    head: call.head,
    commandId: call.commandId,
    ruling: call.ruling,
    proposalId: call.proposal.proposalId,
    proposalDigest: call.proposal.digest
  })
  if (O.isNone(digest))
    return yield* Effect.die(Invariant.make({ message: "A ruling's digest could not be computed from stored values" }))
  return RulingToSign.make({ commandId: call.commandId, digest: digest.value })
})

/**
 * Serve GetPendingProposal under the authenticated session.
 *
 * **Details**
 *
 * Only a person who may rule reads a pending proposal. One that is not waiting, of another organization or never
 * submitted answers `NotPending` alike. Two pending proposals of one id on different steps are told apart by step, the
 * first in the order of their steps answering.
 *
 * @category layers
 */
export const GetPendingProposalLive = GetPendingProposal.toLayer(
  Effect.gen(function* () {
    const store = yield* ProposalRows
    return Effect.fn("GetPendingProposal.read")(function* (input): Effect.fn.Return<
      Domain.Query.ResultOf<typeof GetPendingProposal>,
      NotPermitted | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* reviewer
      const streams = yield* store.rows(actor.organizationId)
      const waiting = pipe(
        pendingOf(actor.organizationId)(streams),
        A.filter((row) => row.proposal.proposalId === input.proposalId),
        A.sortWith((row) => row.proposal.item, Order.String)
      )
      const row = A.head(waiting)
      if (O.isNone(row)) return PendingProposalAnswer.cases.NotPending.make({})
      const { proposal, head } = row.value
      // Named for the proposal and the head it is ruled at: a second press of the same ruling meets the first receipt.
      const at = `${proposal.item}:${proposal.proposalId}@${head}`
      const ruling = { organizationId: actor.organizationId, proposal, head }
      const accept = yield* rulingOf({ ...ruling, ruling: "Accept", commandId: `accept:${at}` })
      const reject = yield* rulingOf({ ...ruling, ruling: "Reject", commandId: `reject:${at}` })
      const openedAt = yield* DateTime.now
      return PendingProposalAnswer.cases.Pending.make({
        item: proposal.item,
        proposalId: proposal.proposalId,
        state: proposal.state,
        reason: proposal.reason,
        validFrom: proposal.validFrom,
        correction: proposal.correction,
        support: proposal.support,
        probes: proposal.probes,
        digest: proposal.digest,
        head,
        openedAt,
        independent: A.some(proposal.support, (source) => Authorship.is.Independent(source.authorship)),
        accept,
        reject
      })
    })
  })
)
