/**
 * Pending claims grouped by step and state with their evidence and private notes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Authorship } from "@inventory/knowledge-contract/values/Authorship.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { ProbeAnswer } from "@inventory/knowledge-contract/values/ProbeAnswer.value"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { ProposalRows } from "./ProposalRows.port.ts"
import { ProposalRowsProjection } from "./ProposalRows.projection.ts"
import { challenged, pageOf, pendingOf, reviewer } from "./Reading.rules.ts"
import { NotPermitted } from "./WorkItem.rejection.ts"
import { Proposal } from "./values/Proposal.value.ts"
import { Proposer } from "./values/Proposer.value.ts"

/**
 * Pending claims grouped by step and state with their evidence and private notes.
 *
 * @category models
 */
export class ListReviewQueue extends Domain.Query(
  "ListReviewQueue",
  {
    input: {},
    success: S.Struct({
      item: Proposal.fields.item,
      state: Proposal.fields.state,
      proposals: S.Array(Proposal.annotateKey({ description: "Pending claim." })).annotateKey({
        description: "Submissions awaiting review."
      }),
      sessions: S.Natural.annotateKey({ description: "Distinct reporting sessions." }),
      sources: S.Natural.annotateKey({ description: "Distinct source locations." }),
      independentSources: S.Natural.annotateKey({ description: "Independently authored locations." }),
      oldestSubmittedAt: S.Finite.annotateKey({ description: "Earliest submission in epoch milliseconds." }),
      answers: S.Array(ProbeAnswer.annotateKey({ description: "One observation." })).annotateKey({
        description: "Probe answers."
      }),
      behind: S.Boolean.annotateKey({ description: "A claim predates the head." }),
      challenged: S.Boolean.annotateKey({ description: "A pending recheck disputes the head." })
    }),
    middleware: [Session],
    rejects: [NotPermitted, StorageUnavailable],
    paged: true,
    waitsFor: [ProposalRowsProjection]
  },
  $I.named("ListReviewQueue", {
    description: "Pending claims grouped by step and state with their evidence and private notes."
  })
) {}

const sourceTarget = ({ pointer }: Proposal["support"][number]) => {
  if (Pointer.guards.GitRange(pointer)) return Struct.omit(pointer, ["span"])
  if (Pointer.guards.SessionSegment(pointer)) return Struct.omit(pointer, ["span"])
  return pointer
}

/**
 * Serve ListReviewQueue under the authenticated session.
 *
 * @category layers
 */
export const ListReviewQueueLive = ListReviewQueue.toLayer(
  Effect.gen(function* () {
    const store = yield* ProposalRows
    return Effect.fn("ListReviewQueue.read")(function* (_input, page): Effect.fn.Return<
      Domain.Query.ResultOf<typeof ListReviewQueue>,
      NotPermitted | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* reviewer
      const streams = yield* store.rows(actor.organizationId)
      const pending = pendingOf(actor.organizationId)(streams)
      const groups = A.groupBy(pending, (r): string => `${r.proposal.item}/${r.proposal.state}`)
      const rows = A.map(R.values(groups), (group) => {
        const proposals = A.map(group, (r) => r.proposal)
        const evidence = A.flatMap(proposals, (p) => p.support)
        const sessions = A.flatMap(proposals, (p) =>
          Proposer.guards.Agent(p.proposer) ? O.toArray(p.proposer.session) : []
        )
        const independent = A.filter(evidence, (x) => Authorship.is.Independent(x.authorship))
        return {
          item: group[0].proposal.item,
          state: group[0].proposal.state,
          proposals,
          sessions: A.dedupe(sessions).length,
          sources: A.dedupe(A.map(evidence, sourceTarget)).length,
          independentSources: A.dedupe(A.map(independent, sourceTarget)).length,
          oldestSubmittedAt: A.min(
            A.map(group, (r) => DateTime.toEpochMillis(r.proposal.submittedAt)),
            Order.Number
          ),
          answers: A.flatMap(proposals, (p) => A.map(p.probes, (probe) => probe.answer)),
          behind: A.some(group, (r) => r.head > r.proposal.head),
          challenged: A.some(group, challenged)
        }
      })
      return pageOf<(typeof rows)[number]>((row) => `${row.item}/${row.state}`)(page)(rows)
    })
  })
)
