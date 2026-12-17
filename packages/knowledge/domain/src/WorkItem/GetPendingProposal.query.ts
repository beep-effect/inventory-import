/**
 * One proposal waiting for a ruling, with the digests a reviewer signs to accept or return it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { ProposalRowsProjection } from "./ProposalRows.projection.ts"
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

/**
 * Serve GetPendingProposal under the authenticated session.
 *
 * @category layers
 */
export const GetPendingProposalLive = GetPendingProposal.toLayer(
  Effect.succeed(
    (): Effect.Effect<
      Domain.Query.ResultOf<typeof GetPendingProposal>,
      NotPermitted | StorageUnavailable,
      CurrentActor
    > => Effect.succeed(PendingProposalAnswer.cases.NotPending.make({}))
  )
)
