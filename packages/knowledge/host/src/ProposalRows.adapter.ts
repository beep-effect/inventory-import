/**
 * `ProposalRows` on D1: each work item's proposals, their rulings, its head and its withdrawal, as the `ProposalRows`
 * projection folds them, kept in `knowledgeRow` under the projection's name. An event handed twice applies once, and a
 * batch whose row moved since it was read fails whole.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import type { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { ProposalStatus } from "@inventory/knowledge-contract/values/ProposalStatus.value"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import type { ProposalRowsShape, ReviewStream } from "@inventory/knowledge-domain/WorkItem/ProposalRows.port"
import { ProposalRows } from "@inventory/knowledge-domain/WorkItem/ProposalRows.port"
import { Proposal } from "@inventory/knowledge-domain/WorkItem/values/Proposal.value"

import { projectionRows } from "./internal/projectionRows.ts"

/** A work item's review rows as `knowledgeRow` stores them: the port's `ReviewStream`, as JSON. */
const ReviewStreamJson: S.Codec<ReviewStream, string> = S.fromJsonString(
  S.toCodecJson(
    S.Struct({
      organizationId: OrganizationId,
      head: Revision,
      withdrawnAt: S.Option(S.DateTimeUtc),
      proposals: S.HashMap(
        ProposalId,
        S.Struct({
          proposal: Proposal,
          status: ProposalStatus,
          returnReason: S.Option(ReturnReason),
          settledAt: S.Option(S.DateTimeUtc),
          ruling: S.Option(S.Struct({ openedAt: S.DateTimeUtc, at: S.DateTimeUtc }))
        })
      )
    })
  )
)

/**
 * `ProposalRows` over the D1 client in context.
 *
 * **Details**
 *
 * Each row is a work item's review stream as the projection folds it, stored as JSON. `rows` reads every item of every
 * organization; the queries keep an actor's own organization.
 *
 * @category layers
 */
export const ProposalRowsD1: Layer.Layer<ProposalRows, never, D1 | D1Client.D1Client> = Layer.effect(
  ProposalRows,
  Effect.gen(function* () {
    const { store } = yield* projectionRows({ projection: "ProposalRows", state: ReviewStreamJson })
    const write: ProposalRowsShape["write"] = store.write
    const rows: ProposalRowsShape["rows"] = store.rows
    return ProposalRows.of({ write, rows })
  })
).pipe(Layer.provide(Drizzle.layer))
