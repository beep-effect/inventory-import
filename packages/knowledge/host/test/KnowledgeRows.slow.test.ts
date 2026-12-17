/**
 * The knowledge projections' rows on the application's D1 migrations: an event handed again applies once, a batch
 * whose row moved since it was read fails on its zero-row guard and writes nothing, the same event landed twice fails
 * on its marker, and `VersionRows` and `ProposalRows` read back what they wrote.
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
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import type { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import type { ReviewStream } from "@inventory/knowledge-domain/WorkItem/ProposalRows.port"
import { ProposalRows } from "@inventory/knowledge-domain/WorkItem/ProposalRows.port"
import { VersionRows } from "@inventory/knowledge-domain/WorkItem/VersionRows.port"
import { Unpublished } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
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

type OnDatabase = D1 | Drizzle | D1Client.D1Client | SqlClient.SqlClient

layer(database)("knowledge projection rows on D1", (it) => {
  it.effect(
    "applies a redelivered event once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, OnDatabase> {
      const at = { projection: "Redelivered", stream: "WorkItem/org_prairie/goals/forms#7" }
      const { store } = yield* applied(at.projection)
      const deliver = (seq: number) => store.write({ stream: at.stream, seq, update: appliedThen(seq) })
      yield* deliver(1)
      yield* deliver(2)
      // Each handed again, after it landed and after a later one did.
      yield* deliver(2)
      yield* deliver(1)
      const stored = yield* storedOf(at)
      expect(stored).toEqual([{ seq: 2, state: "[1,2]", marks: 2 }])
      const rows = yield* store.rows
      expect(rows).toEqual([[1, 2]])
    })
  )

  it.effect(
    "fails the whole batch when its zero-row guard finds the row moved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | S.SchemaError | StorageUnavailable, OnDatabase> {
      const at = { projection: "Guarded", stream: "WorkItem/org_prairie/goals/forms#8" }
      const { store, land } = yield* applied(at.projection)
      yield* store.write({ stream: at.stream, seq: 1, update: appliedThen(1) })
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
        yield* versions.write({ stream, seq: 1, update: () => state })
        const versionRows = yield* versions.rows
        expect(versionRows).toEqual([state])
        const review: ReviewStream = {
          organizationId: OrganizationId.make("org_prairie"),
          head: Revision.make(2),
          withdrawnAt: O.some(DateTime.makeUnsafe("2026-12-04T09:00:00.000Z")),
          proposals: HashMap.empty()
        }
        yield* proposals.write({ stream, seq: 1, update: () => review })
        const read = yield* proposals.rows
        expect(A.map(read, ({ organizationId, head, withdrawnAt }) => ({ organizationId, head, withdrawnAt }))).toEqual(
          [{ organizationId: review.organizationId, head: review.head, withdrawnAt: review.withdrawnAt }]
        )
        expect(A.map(read, ({ proposals }) => HashMap.size(proposals))).toEqual([0])
      })
    )
  }
)
