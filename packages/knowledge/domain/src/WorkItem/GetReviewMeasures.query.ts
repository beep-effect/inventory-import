/**
 * Queue age and review durations with proposal counts by harness and model.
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

import * as Domain from "@alchemy.run/domain"

import { ProposalStatus } from "@inventory/knowledge-contract/values/ProposalStatus.value"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { ProposalRows } from "./ProposalRows.port.ts"
import { ProposalRowsProjection } from "./ProposalRows.projection.ts"
import { reviewer, historiesOf, proposalsOf } from "./Reading.rules.ts"
import { VersionRows } from "./VersionRows.port.ts"
import { VersionRowsProjection } from "./VersionRows.projection.ts"
import { NotPermitted } from "./WorkItem.rejection.ts"
import { WorkItemState } from "./WorkItem.state.ts"
import { Proposer } from "./values/Proposer.value.ts"

/**
 * Queue age and review durations with proposal counts by harness and model.
 *
 * @category models
 */
export class GetReviewMeasures extends Domain.Query(
  "GetReviewMeasures",
  {
    input: {
      from: S.DateTimeUtcFromString.annotateKey({ description: "Inclusive period start." }),
      until: S.DateTimeUtcFromString.annotateKey({ description: "Exclusive period end." })
    },
    success: S.Struct({
      oldestMinutes: S.Number.annotateKey({ description: "Oldest pending age." }),
      medianMinutes: S.Number.annotateKey({ description: "Median pending age." }),
      minutesPerRuling: S.Number.annotateKey({ description: "Mean human review time." }),
      groups: S.Array(
        S.Struct({
          harness: S.String.annotateKey({ description: "Reporting harness." }),
          model: S.String.annotateKey({ description: "Reporting model." }),
          proposed: S.Natural.annotateKey({ description: "Claims submitted." }),
          accepted: S.Natural.annotateKey({ description: "Claims accepted." }),
          rejected: S.Natural.annotateKey({ description: "Claims returned." })
        }).annotateKey({ description: "One reporting group." })
      ).annotateKey({ description: "Proposal counts." })
    }),
    middleware: [Session],
    rejects: [NotPermitted],
    waitsFor: [VersionRowsProjection, ProposalRowsProjection]
  },
  $I.named("GetReviewMeasures", {
    description: "Queue age and review durations with proposal counts by harness and model."
  })
) {}

/**
 * Serve GetReviewMeasures under the authenticated session.
 *
 * @category layers
 */
export const GetReviewMeasuresLive = GetReviewMeasures.toLayer(
  Effect.gen(function* () {
    const versions = yield* VersionRows
    const store = yield* ProposalRows
    return Effect.fn("GetReviewMeasures.read")(function* (input): Effect.fn.Return<
      Domain.Query.ResultOf<typeof GetReviewMeasures>,
      NotPermitted,
      CurrentActor
    > {
      const actor = yield* reviewer
      const streams = yield* store.rows
      const histories = yield* versions.rows
      const rows = proposalsOf(actor.organizationId)(streams)
      const within = (at: DateTime.Utc) =>
        DateTime.isGreaterThanOrEqualTo(at, input.from) && DateTime.isLessThan(at, input.until)
      const minutes = (start: DateTime.Utc) => (end: DateTime.Utc) =>
        Math.max(0, DateTime.toEpochMillis(end) - DateTime.toEpochMillis(start)) / 60000
      const ages = A.sort(
        A.flatMap(rows, (r) =>
          !O.exists(r.withdrawnAt, (t) => DateTime.isLessThan(t, input.until)) &&
          !O.exists(r.ruling, (d) => DateTime.isLessThan(d.at, input.until)) &&
          DateTime.isLessThan(r.proposal.submittedAt, input.until)
            ? [minutes(r.proposal.submittedAt)(input.until)]
            : []
        ),
        Order.Number
      )
      const decisions = A.flatMap(rows, (r) =>
        O.exists(r.returnReason, ReturnReason.is.AlreadyPublished) ? [] : O.toArray(r.ruling)
      )
      const withdrawals = A.flatMap(historiesOf(actor.organizationId)(histories), (s) =>
        WorkItemState.guards.Withdrawn(s) ? [s.withdrawal] : []
      )
      const rulings = A.filter(A.appendAll(decisions, withdrawals), (r) => within(r.at))
      const durations = A.map(rulings, (r) => minutes(r.openedAt)(r.at))
      const attributed = A.flatMap(rows, (r) => {
        const who = r.proposal.proposer
        if (!Proposer.guards.Agent(who) || O.isNone(who.session) || O.isNone(who.model)) return []
        const proposed = within(r.proposal.submittedAt),
          ruled = O.exists(r.ruling, (d) => within(d.at))
        return proposed || ruled
          ? [{ harness: who.session.value.harness, model: who.model.value, status: r.status, proposed, ruled }]
          : []
      })
      const grouped = A.groupBy(attributed, (r) => `${r.harness.length}:${r.harness}${r.model}`)
      const groups = A.map(R.values(grouped), (g) => ({
        harness: g[0].harness,
        model: g[0].model,
        proposed: A.filter(g, (r) => r.proposed).length,
        accepted: A.filter(g, (r) => r.ruled && ProposalStatus.is.Accepted(r.status)).length,
        rejected: A.filter(g, (r) => r.ruled && ProposalStatus.is.Rejected(r.status)).length
      }))
      const middle = Math.floor(ages.length / 2)
      return {
        groups,
        oldestMinutes: A.isArrayNonEmpty(ages) ? A.lastNonEmpty(ages) : 0,
        medianMinutes: A.isArrayNonEmpty(ages)
          ? (A.getUnsafe(ages, middle) + A.getUnsafe(ages, Math.floor((ages.length - 1) / 2))) / 2
          : 0,
        minutesPerRuling: A.isArrayNonEmpty(durations)
          ? A.reduce(durations, 0, (total, n) => total + n) / durations.length
          : 0
      }
    })
  })
)
