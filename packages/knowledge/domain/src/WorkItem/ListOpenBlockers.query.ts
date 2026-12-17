/**
 * Open blockers at both cutoffs with outstanding challenges.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { answerAt } from "./AsOf.rules.ts"
import { ProposalRows } from "./ProposalRows.port.ts"
import { ProposalRowsProjection } from "./ProposalRows.projection.ts"
import { challenged, historiesOf, pageOf, pendingOf, reviewer } from "./Reading.rules.ts"
import { VersionRows } from "./VersionRows.port.ts"
import { VersionRowsProjection } from "./VersionRows.projection.ts"
import { NotPermitted } from "./WorkItem.rejection.ts"
import { Proposal } from "./values/Proposal.value.ts"

/**
 * Open blockers at both cutoffs with outstanding challenges.
 *
 * @category models
 */
export class ListOpenBlockers extends Domain.Query(
  "ListOpenBlockers",
  {
    input: {
      validAt: S.DateTimeUtcFromString.annotateKey({ description: "Effective time." }),
      knownAt: S.DateTimeUtcFromString.annotateKey({ description: "Knowledge cutoff." })
    },
    success: S.Struct({
      item: Proposal.fields.item,
      reason: Proposal.fields.reason,
      validFrom: Proposal.fields.validFrom,
      challenged: S.Boolean.annotateKey({ description: "A pending recheck disputes the head." })
    }),
    middleware: [Session],
    rejects: [NotPermitted, StorageUnavailable],
    paged: true,
    waitsFor: [ProposalRowsProjection, VersionRowsProjection]
  },
  $I.named("ListOpenBlockers", { description: "Open blockers at both cutoffs with outstanding challenges." })
) {}

/**
 * Serve ListOpenBlockers under the authenticated session.
 *
 * @category layers
 */
export const ListOpenBlockersLive = ListOpenBlockers.toLayer(
  Effect.gen(function* () {
    const versions = yield* VersionRows
    const store = yield* ProposalRows
    return Effect.fn("ListOpenBlockers.read")(function* (input, page): Effect.fn.Return<
      Domain.Query.ResultOf<typeof ListOpenBlockers>,
      NotPermitted | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* reviewer
      const streams = yield* store.rows(actor.organizationId)
      const histories = yield* versions.rows(actor.organizationId)
      const open = pendingOf(actor.organizationId)(streams)
      const rows = A.flatMap(historiesOf(actor.organizationId)(histories), (state) => {
        const answer = answerAt(state, input.validAt, input.knownAt)
        if (!WorkItemAnswer.guards.Answered(answer) || !BlockerState.is.Blocked(answer.state)) return []
        return [
          {
            item: state.item,
            reason: answer.reason,
            validFrom: answer.validFrom,
            challenged: A.some(open, (row) => row.proposal.item === state.item && challenged(row))
          }
        ]
      })
      return pageOf<(typeof rows)[number]>((row) => row.item)(page)(rows)
    })
  })
)
