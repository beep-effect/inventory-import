/**
 * `ProposalRows` on D1: each work item's review as a head row (its organization, head and withdrawal) in
 * `knowledgeRow` under the projection's name, and each of its proposals with their rulings as its own
 * `knowledgeProposalRow`, so no one row grows with the number of proposals. An event handed twice applies once, and a
 * batch whose head row moved since it was read fails whole, its proposal rows with it.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, sql } from "drizzle-orm"

import type { D1 } from "@beep/d1/D1"
import { NoRows } from "@beep/d1/D1"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { ProposalStatus } from "@inventory/knowledge-contract/values/ProposalStatus.value"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import type { ProposalRowsShape, ReviewRow, ReviewStream } from "@inventory/knowledge-domain/WorkItem/ProposalRows.port"
import { ProposalRows } from "@inventory/knowledge-domain/WorkItem/ProposalRows.port"
import { Proposal } from "@inventory/knowledge-domain/WorkItem/values/Proposal.value"

import { knowledgeProposalRow } from "./KnowledgeProposalRow.table.ts"
import type { Beside, Place } from "./internal/projectionRows.ts"
import { projectionRows, refused } from "./internal/projectionRows.ts"

/** The head of a work item's review: its `ReviewStream` without its proposals. */
interface ReviewHead {
  readonly organizationId: OrganizationId
  readonly head: Revision
  readonly withdrawnAt: O.Option<DateTime.Utc>
}

/** A work item's review head as `knowledgeRow` stores it, as JSON. */
const ReviewHeadJson: S.Codec<ReviewHead, string> = S.toCodecJson(
  S.Struct({
    organizationId: OrganizationId,
    head: Revision,
    withdrawnAt: S.Option(S.DateTimeUtc)
  })
).pipe(S.fromJsonString)

/** One proposal's review row as `knowledgeProposalRow` stores it, as JSON. */
const ReviewRowJson: S.Codec<ReviewRow, string> = S.toCodecJson(
  S.Struct({
    proposal: Proposal,
    status: ProposalStatus,
    returnReason: S.Option(ReturnReason),
    settledAt: S.Option(S.DateTimeUtc),
    ruling: S.Option(S.Struct({ openedAt: S.DateTimeUtc, at: S.DateTimeUtc }))
  })
).pipe(S.fromJsonString)

/**
 * `ProposalRows` over the D1 client in context.
 *
 * **Details**
 *
 * A work item's review is a head row in `knowledgeRow` and one `knowledgeProposalRow` for each proposal. `write`
 * reads the head and the item's proposal rows, hands the projection the whole previous `ReviewStream`, and writes the
 * new head with only the proposal rows the event changed, in the head's guarded batch: a head moved since it was read,
 * or an event applied already, fails the batch and writes none of them. `rows` reads one organization's heads and
 * proposal rows, each filtered in SQL, and puts each item's review back together.
 *
 * **Gotchas**
 *
 * A proposal row is written only in its head's batch, so a proposal row with no head is never read: `rows` starts
 * from the heads.
 *
 * @category layers
 */
export const ProposalRowsD1: Layer.Layer<ProposalRows, never, D1 | D1Client.D1Client> = Layer.effect(
  ProposalRows,
  Effect.gen(function* () {
    const heads = yield* projectionRows({ projection: "ProposalRows", state: ReviewHeadJson })
    const query = yield* drizzleReads

    const atPlace = ({ organizationId, stream }: { readonly organizationId: string; readonly stream: string }) =>
      and(eq(knowledgeProposalRow.organizationId, organizationId), eq(knowledgeProposalRow.stream, stream))

    // One item's proposal rows as stored.
    const storedProposals = SqlSchema.findAll({
      Request: S.Struct({ organizationId: OrganizationId, stream: S.String }),
      Result: S.Struct({ proposalId: ProposalId, state: ReviewRowJson }),
      execute: (place) =>
        query((db) =>
          db
            .select({ proposalId: knowledgeProposalRow.proposalId, state: knowledgeProposalRow.state })
            .from(knowledgeProposalRow)
            .where(atPlace(place))
        )
    })
    // One organization's proposal rows, each with its item's stream.
    const proposalsOfOrganization = SqlSchema.findAll({
      Request: OrganizationId,
      Result: S.Struct({ stream: S.String, proposalId: ProposalId, state: ReviewRowJson }),
      execute: (organizationId) =>
        query((db) =>
          db
            .select({
              stream: knowledgeProposalRow.stream,
              proposalId: knowledgeProposalRow.proposalId,
              state: knowledgeProposalRow.state
            })
            .from(knowledgeProposalRow)
            .where(eq(knowledgeProposalRow.organizationId, organizationId))
        )
    })

    // A proposal's row as the event leaves it, over the row stored for it if there is one.
    const put = yield* Drizzle.statement({
      Request: S.Struct({
        organizationId: OrganizationId,
        stream: S.String,
        proposalId: ProposalId,
        state: ReviewRowJson
      }),
      Result: NoRows,
      build: ({ request: { organizationId, stream, proposalId, state }, db }) =>
        db
          .insert(knowledgeProposalRow)
          .values({ organizationId, stream, proposalId, state })
          .onConflictDoUpdate({
            target: [knowledgeProposalRow.organizationId, knowledgeProposalRow.stream, knowledgeProposalRow.proposalId],
            set: { state: sql`excluded.state` }
          })
    })
    // A proposal the event takes out of the item's review.
    const drop = yield* Drizzle.statement({
      Request: S.Struct({ organizationId: OrganizationId, stream: S.String, proposalId: ProposalId }),
      Result: NoRows,
      build: ({ request: { organizationId, stream, proposalId }, db }) =>
        db
          .delete(knowledgeProposalRow)
          .where(and(atPlace({ organizationId, stream }), eq(knowledgeProposalRow.proposalId, proposalId)))
    })

    // The statements that bring an item's proposal rows from what was read to the proposals the event leaves. The
    // projection makes a new row for each proposal it changes and keeps every other as it was read, so a row is
    // written when it is not the very row read; a row rewritten as it was costs a write, never a wrong row.
    const changesOf = (change: {
      readonly place: Place
      readonly previous: HashMap.HashMap<ProposalId, ReviewRow>
      readonly next: HashMap.HashMap<ProposalId, ReviewRow>
    }): ReadonlyArray<Beside> => {
      const { place, previous, next } = change
      const written = A.filter(
        next.pipe(HashMap.toEntries),
        ([proposalId, row]) => !O.exists(previous.pipe(HashMap.get(proposalId)), (read) => read === row)
      )
      const removed = A.filter(
        previous.pipe(HashMap.keys, A.fromIterable),
        (proposalId) => !next.pipe(HashMap.has(proposalId))
      )
      return [
        ...A.map(written, ([proposalId, state]) => put({ ...place, proposalId, state })),
        ...A.map(removed, (proposalId) => drop({ ...place, proposalId }))
      ]
    }

    const write: ProposalRowsShape["write"] = Effect.fn("ProposalRows.write")(function* ({
      organizationId,
      stream,
      seq,
      update
    }): Effect.fn.Return<void, StorageUnavailable> {
      const place = { organizationId, stream }
      const found = yield* heads.read(place).pipe(refused({ step: "ProposalRows.write", during: "Read" }))
      if (O.exists(found, (row) => row.seq >= seq)) return
      const storedRows = yield* storedProposals(place).pipe(refused({ step: "ProposalRows.write", during: "Read" }))
      const read = HashMap.fromIterable(
        A.map(storedRows, ({ proposalId, state }): readonly [ProposalId, ReviewRow] => [proposalId, state])
      )
      const previous = O.map(found, ({ state }): ReviewStream => ({
        organizationId: state.organizationId,
        head: state.head,
        withdrawnAt: state.withdrawnAt,
        proposals: read
      }))
      const next = update(previous)
      const beside = changesOf({ place, previous: read, next: next.proposals })
      yield* heads
        .landBeside({
          landing: {
            organizationId,
            stream,
            seq,
            expected: O.map(found, (row) => row.seq),
            state: { organizationId: next.organizationId, head: next.head, withdrawnAt: next.withdrawnAt }
          },
          beside
        })
        .pipe(refused({ step: "ProposalRows.write", during: "Write" }))
    })

    const rows: ProposalRowsShape["rows"] = Effect.fn("ProposalRows.rows")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<ReviewStream>, StorageUnavailable> {
      const headRows = yield* heads.all(organizationId).pipe(refused({ step: "ProposalRows.rows", during: "Read" }))
      const proposalRows = yield* proposalsOfOrganization(organizationId).pipe(
        refused({ step: "ProposalRows.rows", during: "Read" })
      )
      const streams = HashMap.fromIterable(
        A.map(headRows, ({ stream, state }): readonly [string, ReviewStream] => [
          stream,
          {
            organizationId: state.organizationId,
            head: state.head,
            withdrawnAt: state.withdrawnAt,
            proposals: HashMap.empty()
          }
        ])
      )
      const whole = A.reduce(proposalRows, streams, (all, { stream, proposalId, state }) =>
        HashMap.modify(all, stream, (review): ReviewStream => ({
          ...review,
          proposals: HashMap.set(review.proposals, proposalId, state)
        }))
      )
      return whole.pipe(HashMap.values, A.fromIterable)
    })

    return ProposalRows.of({ write, rows })
  })
).pipe(Layer.provide(Drizzle.layer))
