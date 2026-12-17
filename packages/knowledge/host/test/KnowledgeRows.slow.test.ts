/**
 * The knowledge projections' rows on the application's D1 migrations: an event handed again applies once, a batch
 * whose row moved since it was read fails on its zero-row guard and writes nothing, statements beside it included, the
 * same event landed twice fails on its marker, `VersionRows` and `ProposalRows` read back what they wrote and only the
 * organization asked for, and a work item's proposals each keep a row of their own, so 300 long notes read back whole.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { D1 } from "@beep/d1/D1"
import { NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { ProposalStatus } from "@inventory/knowledge-contract/values/ProposalStatus.value"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import type { ReviewRow, ReviewStream } from "@inventory/knowledge-domain/WorkItem/ProposalRows.port"
import { ProposalRows } from "@inventory/knowledge-domain/WorkItem/ProposalRows.port"
import { VersionRows } from "@inventory/knowledge-domain/WorkItem/VersionRows.port"
import { Unpublished } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
import { Proposal } from "@inventory/knowledge-domain/WorkItem/values/Proposal.value"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"
import { knowledgeProposalRow } from "@inventory/knowledge-host/KnowledgeProposalRow.table"
import { ProposalRowsD1 } from "@inventory/knowledge-host/ProposalRowsD1"
import { VersionRowsD1 } from "@inventory/knowledge-host/VersionRowsD1"

import { projectionRows } from "../src/internal/projectionRows.ts"

const database = D1Test.layer(
  D1TestOptions.make({ migrations: new URL("../../../../apps/inventory/migrations/", import.meta.url) })
)

/** A trial projection that keeps, for each stream, the number of every event it applied, in the order applied. */
const applied = (projection: string) => projectionRows({ projection, state: S.Int.pipe(S.Array, S.fromJsonString) })
/** What the trial projection makes of event `seq`: the numbers it applied before, and this one. */
const appliedThen = (seq: number) => (previous: O.Option<ReadonlyArray<number>>) =>
  previous.pipe(O.toArray, A.flatten, A.append(seq))

/** A trial projection's stored row of one stream, with how many markers it has: none when no row is stored. */
const storedOf = Effect.fnUntraced(function* (at: {
  readonly projection: string
  readonly stream: string
}): Effect.fn.Return<
  ReadonlyArray<{ readonly seq: number; readonly state: string; readonly marks: number }>,
  never,
  SqlClient.SqlClient
> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.Struct({ projection: S.String, stream: S.String }),
    Result: S.Struct({ seq: S.Int, state: S.String, marks: S.Int }),
    execute: ({ projection, stream }) => sql`SELECT seq, state,
      (SELECT count(*) FROM knowledgeProjectionMarker WHERE projection = ${projection} AND stream = ${stream}) AS marks
      FROM knowledgeRow WHERE projection = ${projection} AND stream = ${stream}`
  })(at).pipe(Effect.orDie)
})

/** The proposal rows stored for one stream, by proposal. */
const proposalRowsOf = Effect.fnUntraced(function* (
  stream: string
): Effect.fn.Return<ReadonlyArray<{ readonly proposalId: string }>, never, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.String,
    Result: S.Struct({ proposalId: S.String }),
    execute: (at) => sql`SELECT proposalId FROM knowledgeProposalRow WHERE stream = ${at} ORDER BY proposalId`
  })(stream).pipe(Effect.orDie)
})

/** A proposal row written beside a projection's row, as `ProposalRowsD1` writes its proposals. */
const besideRow = Drizzle.statement({
  Request: S.Struct({ organizationId: S.String, stream: S.String, proposalId: S.String, state: S.String }),
  Result: NoRows,
  build: ({ request, db }) => db.insert(knowledgeProposalRow).values(request)
})

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")

type OnDatabase = D1 | Drizzle | D1Client.D1Client | SqlClient.SqlClient

layer(database)("knowledge projection rows on D1", (it) => {
  it.effect(
    "applies a redelivered event once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, OnDatabase> {
      const at = { projection: "Redelivered", stream: "WorkItem/org_prairie/goals/forms#7" }
      const { store } = yield* applied(at.projection)
      const deliver = (seq: number) =>
        store.write({ organizationId: prairie, stream: at.stream, seq, update: appliedThen(seq) })
      yield* deliver(1)
      yield* deliver(2)
      // Each handed again, after it landed and after a later one did.
      yield* deliver(2)
      yield* deliver(1)
      const stored = yield* storedOf(at)
      expect(stored).toEqual([{ seq: 2, state: "[1,2]", marks: 2 }])
      const rows = yield* store.rows(prairie)
      expect(rows).toEqual([[1, 2]])
      const elsewhere = yield* store.rows(northline)
      expect(elsewhere).toEqual([])
    })
  )

  it.effect(
    "fails the whole batch when its zero-row guard finds the row moved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | S.SchemaError | StorageUnavailable, OnDatabase> {
      const at = { projection: "Guarded", organizationId: prairie, stream: "WorkItem/org_prairie/goals/forms#8" }
      const { store, land, landBeside } = yield* applied(at.projection)
      yield* store.write({ organizationId: prairie, stream: at.stream, seq: 1, update: appliedThen(1) })
      // A write that read the item before its first row landed: its upsert updates no row.
      const readBefore = yield* land({ ...at, seq: 2, expected: O.none(), state: [2] }).pipe(
        Effect.match({ onFailure: (failure) => failure._tag, onSuccess: () => "Landed" })
      )
      expect(readBefore).toBe("D1Error")
      // A write that read the row at a number it no longer holds.
      const readStale = yield* land({ ...at, seq: 2, expected: O.some(0), state: [2] }).pipe(
        Effect.match({ onFailure: (failure) => failure._tag, onSuccess: () => "Landed" })
      )
      expect(readStale).toBe("D1Error")
      // A statement beside a refused row lands with it or not at all.
      const aside = yield* besideRow
      const readStaleBeside = yield* landBeside({
        landing: { ...at, seq: 2, expected: O.some(0), state: [2] },
        beside: [aside({ organizationId: prairie, stream: at.stream, proposalId: "aside", state: "{}" })]
      }).pipe(Effect.match({ onFailure: (failure) => failure._tag, onSuccess: () => "Landed" }))
      expect(readStaleBeside).toBe("D1Error")
      const asideRows = yield* proposalRowsOf(at.stream)
      expect(asideRows).toEqual([])
      const afterRefusals = yield* storedOf(at)
      expect(afterRefusals).toEqual([{ seq: 1, state: "[1]", marks: 1 }])
      // A write that read a row of a stream that has none: it inserts no row.
      const unstored = { ...at, stream: "WorkItem/org_prairie/goals/forms#10" }
      const readMissing = yield* land({ ...unstored, seq: 2, expected: O.some(1), state: [2] }).pipe(
        Effect.match({ onFailure: (failure) => failure._tag, onSuccess: () => "Landed" })
      )
      expect(readMissing).toBe("D1Error")
      const afterMissing = yield* storedOf(unstored)
      expect(afterMissing).toEqual([])
      // At the number it was read at, the same write lands with its marker.
      yield* land({ ...at, seq: 2, expected: O.some(1), state: [1, 2] })
      const landed = yield* storedOf(at)
      expect(landed).toEqual([{ seq: 2, state: "[1,2]", marks: 2 }])
      // The same event landed again over its own row fails on its marker's key, and its upsert is undone with it.
      const twice = yield* land({ ...at, seq: 2, expected: O.some(2), state: [1, 2, 2] }).pipe(
        Effect.match({ onFailure: (failure) => failure._tag, onSuccess: () => "Landed" })
      )
      expect(twice).toBe("D1Error")
      const afterTwice = yield* storedOf(at)
      expect(afterTwice).toEqual([{ seq: 2, state: "[1,2]", marks: 2 }])
    })
  )
})

/** A work item's review with no proposals yet, of `organizationId`. */
const reviewOf = (organizationId: OrganizationId): ReviewStream => ({
  organizationId,
  head: Revision.make(2),
  withdrawnAt: O.some(DateTime.makeUnsafe("2026-12-04T09:00:00.000Z")),
  proposals: HashMap.empty()
})

/** A note of 2,000 code points, each four bytes in UTF-8: 8,000 bytes a note. */
const longNote = Str.repeat("😀", 2000)

/** Proposal `n` of a work item, pending, with a note of 2,000 code points. */
const pendingProposal = Effect.fnUntraced(function* (n: number): Effect.fn.Return<ReviewRow, S.SchemaError> {
  const instant = "2026-12-02T12:00:00.000Z"
  const proposal = yield* Proposal.decodeUnknownEffect({
    proposalId: `p${n}`,
    item: "goals/forms#11",
    state: "Blocked",
    reason: Reason.cases.WaitsOnPullRequest.make({ number: 704 }),
    validFrom: instant,
    head: 0,
    probes: [],
    submittedAt: instant,
    digest: Str.repeat("a", 64),
    proposer: Proposer.cases.Person.make({ memberId: MemberId.make("reviewer") }),
    support: [
      {
        pointer: Pointer.cases.PullRequest.make({ number: 704, head: Str.repeat("b", 40) }),
        authorship: "Independent"
      }
    ],
    note: longNote
  })
  return { proposal, status: "Pending", returnReason: O.none(), settledAt: O.none(), ruling: O.none() }
})

layer(Layer.merge(VersionRowsD1, ProposalRowsD1).pipe(Layer.provideMerge(database)))(
  "the knowledge model's ports on D1",
  (it) => {
    it.effect(
      "VersionRows and ProposalRows read back the rows they wrote",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, VersionRows | ProposalRows> {
        const versions = yield* VersionRows
        const proposals = yield* ProposalRows
        const stream = "WorkItem/org_prairie/goals/forms#9"
        const state = Unpublished.make({})
        yield* versions.write({ organizationId: prairie, stream, seq: 1, update: () => state })
        const versionRows = yield* versions.rows(prairie)
        expect(versionRows).toEqual([state])
        const review = reviewOf(prairie)
        yield* proposals.write({ organizationId: prairie, stream, seq: 1, update: () => review })
        const read = yield* proposals.rows(prairie)
        expect(A.map(read, ({ organizationId, head, withdrawnAt }) => ({ organizationId, head, withdrawnAt }))).toEqual(
          [{ organizationId: review.organizationId, head: review.head, withdrawnAt: review.withdrawnAt }]
        )
        expect(A.map(read, ({ proposals }) => HashMap.size(proposals))).toEqual([0])
      })
    )

    it.effect(
      "reads one organization's rows and never another's",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable | S.SchemaError,
        VersionRows | ProposalRows
      > {
        const versions = yield* VersionRows
        const proposals = yield* ProposalRows
        const ofPrairie = "WorkItem/org_prairie/goals/forms#12"
        const ofNorthline = "WorkItem/org_northline/goals/forms#12"
        const prairieState = Unpublished.make({ organizationId: O.some(prairie) })
        const northlineState = Unpublished.make({ organizationId: O.some(northline) })
        yield* versions.write({ organizationId: prairie, stream: ofPrairie, seq: 1, update: () => prairieState })
        yield* versions.write({ organizationId: northline, stream: ofNorthline, seq: 1, update: () => northlineState })
        const row = yield* pendingProposal(1)
        const withOne = (organizationId: OrganizationId): ReviewStream => ({
          ...reviewOf(organizationId),
          proposals: HashMap.make([row.proposal.proposalId, row])
        })
        yield* proposals.write({ organizationId: prairie, stream: ofPrairie, seq: 1, update: () => withOne(prairie) })
        yield* proposals.write({
          organizationId: northline,
          stream: ofNorthline,
          seq: 1,
          update: () => withOne(northline)
        })
        const prairieVersions = yield* versions.rows(prairie)
        const northlineVersions = yield* versions.rows(northline)
        // The other tests of this database write org_prairie's rows too; org_northline has only these.
        expect(prairieVersions).toContainEqual(prairieState)
        expect(prairieVersions).not.toContainEqual(northlineState)
        expect(northlineVersions).toEqual([northlineState])
        const prairieReviews = yield* proposals.rows(prairie)
        const northlineReviews = yield* proposals.rows(northline)
        expect(A.dedupe(A.map(prairieReviews, (review) => review.organizationId))).toEqual([prairie])
        expect(A.map(northlineReviews, (review) => [review.organizationId, HashMap.size(review.proposals)])).toEqual([
          [northline, 1]
        ])
      })
    )

    it.effect(
      "keeps 300 proposals with notes of 2,000 code points each, and reads them back whole",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable | S.SchemaError,
        ProposalRows | SqlClient.SqlClient
      > {
        const proposals = yield* ProposalRows
        const stream = "WorkItem/org_prairie/goals/forms#11"
        const rows = yield* Effect.forEach(A.makeBy(300, Num.increment), pendingProposal, { concurrency: 1 })
        const review: ReviewStream = {
          ...reviewOf(prairie),
          proposals: HashMap.fromIterable(
            A.map(rows, (row): readonly [ProposalId, ReviewRow] => [row.proposal.proposalId, row])
          )
        }
        yield* proposals.write({ organizationId: prairie, stream, seq: 1, update: () => review })
        // A ruling of one proposal, then that event handed again with a change it must not apply.
        const accept = (previous: O.Option<ReviewStream>): ReviewStream =>
          O.match(previous, {
            onNone: () => review,
            onSome: (stored) => ({
              ...stored,
              proposals: HashMap.modify(stored.proposals, ProposalId.make("p1"), (row): ReviewRow => ({
                ...row,
                status: "Accepted"
              }))
            })
          })
        yield* proposals.write({ organizationId: prairie, stream, seq: 2, update: accept })
        yield* proposals.write({ organizationId: prairie, stream, seq: 2, update: () => reviewOf(prairie) })
        const read = yield* proposals.rows(prairie)
        const ofItem = A.filter(read, (stored) => stored.proposals.pipe(HashMap.has(ProposalId.make("p300"))))
        const kept = A.flatMap(ofItem, (stored) => stored.proposals.pipe(HashMap.values, A.fromIterable))
        expect(kept.length).toBe(300)
        expect(A.filter(kept, (row) => O.contains(row.proposal.note, longNote)).length).toBe(300)
        expect(A.filter(kept, (row) => ProposalStatus.is.Accepted(row.status)).length).toBe(1)
        expect(A.filter(kept, (row) => ProposalStatus.is.Pending(row.status)).length).toBe(299)
        // Each proposal is a row of its own: together they pass D1's 2,000,000 bytes for one row, and none comes near it.
        const sql = yield* SqlClient.SqlClient
        const sizes = yield* SqlSchema.findAll({
          Request: S.String,
          Result: S.Struct({ count: S.Int, total: S.Int, widest: S.Int }),
          execute: (at) => sql`SELECT count(*) AS count, sum(length(CAST(state AS BLOB))) AS total,
            max(length(CAST(state AS BLOB))) AS widest FROM knowledgeProposalRow WHERE stream = ${at}`
        })(stream).pipe(Effect.orDie)
        expect(A.map(sizes, ({ count }) => count)).toEqual([300])
        expect(A.every(sizes, ({ total, widest }) => total > 2_000_000 && widest < 20_000)).toBe(true)
      })
    )
  }
)
