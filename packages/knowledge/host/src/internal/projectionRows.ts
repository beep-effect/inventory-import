/**
 * One knowledge projection's rows on D1: each work item's row, under the organization owning the item, read with the
 * number of the last event it applied, an event at or below that number skipped, and every other written in one
 * guarded batch. The guard must stay a required
 * insert: D1 runs a conditional update that matches no row as a success.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, sql } from "drizzle-orm"

import type { Pending } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Stage } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageStep, StorageUnavailable } from "@inventory/kernel/Storage"
import { storageUnreachable } from "@inventory/kernel/Storage"
import type { RowStore } from "@inventory/knowledge-domain/WorkItem/RowStore.port"

import { knowledgeProjectionMarker } from "../KnowledgeProjectionMarker.table.ts"
import { knowledgeRow } from "../KnowledgeRow.table.ts"

/**
 * Where one work item's row is: the organization owning the item and the item's event stream.
 *
 * @category models
 */
export interface Place {
  readonly organizationId: OrganizationId
  readonly stream: string
}

/**
 * One guarded write of a projection's row: the item's place, the event's number, the number the row was read at (none
 * when no row was read), and the row the event makes.
 *
 * @category models
 */
export interface Landing<T> extends Place {
  readonly seq: number
  readonly expected: O.Option<number>
  readonly state: T
}

/**
 * A projection's row as read: the number of the last event it applied, and the row.
 *
 * @category models
 */
export interface Stored<T> {
  readonly seq: number
  readonly state: T
}

/**
 * A write statement of the same batch as a row's guarded write, landing or failing with it.
 *
 * @category models
 */
export type Beside = Pending<NoRows>

/**
 * A projection's rows on D1, and the guarded batch its writes land through.
 *
 * @category models
 */
export interface ProjectionRows<T> {
  /** The projection's port: what its writer and its queries ask for. */
  readonly store: RowStore<T>
  /** One item's row, read with the number of the last event it applied: none when no row is stored. */
  readonly read: (place: Place) => Effect.Effect<O.Option<Stored<T>>, D1Error | S.SchemaError>
  /** Every item's row of one organization, each with its stream. */
  readonly all: (
    organizationId: OrganizationId
  ) => Effect.Effect<ReadonlyArray<{ readonly stream: string; readonly state: T }>, D1Error | S.SchemaError>
  /**
   * Writes one row in one batch, and fails the batch when the row is no longer at `expected` or the event was applied
   * already: the upsert matches no row, its marker's number is read back as NULL, and the marker's NOT NULL refuses it.
   */
  readonly land: (landing: Landing<T>) => Effect.Effect<void, D1Error | S.SchemaError>
  /** `land`, with `beside` written in the same batch after the row and before its marker: all land, or none does. */
  readonly landBeside: (write: {
    readonly landing: Landing<T>
    readonly beside: ReadonlyArray<Beside>
  }) => Effect.Effect<void, D1Error | S.SchemaError>
}

/**
 * A failure of D1 under `step`: its SQL failing is a `StorageUnavailable` during `during`; a statement D1 could not
 * encode, rows it could not decode, and our own request or rows refused by their Schema die, naming the step.
 *
 * **When to use**
 *
 * Around every read and write of a knowledge store on D1, so its port fails only with `StorageUnavailable`.
 *
 * @category combinators
 */
export const refused =
  ({ step, during }: { readonly step: string; readonly during: StorageStep }) =>
  <A, R>(effect: Effect.Effect<A, D1Error | S.SchemaError, R>): Effect.Effect<A, StorageUnavailable, R> =>
    Effect.catchTags(effect, {
      D1Error: (failure) =>
        D1Stage.match(failure.stage, {
          Execute: () => storageUnreachable({ during, failure }),
          Encode: () => Effect.die(Invariant.make({ message: `${step}: ${failure.message}` })),
          Decode: () => Effect.die(Invariant.make({ message: `${step}: ${failure.message}` }))
        }),
      SchemaError: () =>
        Effect.die(Invariant.make({ message: `${step}: its request or the stored rows failed their own Schema` }))
    })

/**
 * The rows of `projection` in `knowledgeRow`, each `state` stored through its JSON codec under the organization owning
 * its work item.
 *
 * **When to use**
 *
 * Where a knowledge projection's port is built on D1: `VersionRowsD1`, and the head rows of `ProposalRowsD1`.
 *
 * **Details**
 *
 * `write` reads the item's row first. An event whose number is at or below the row's ends there, so an event handed
 * twice applies once. Otherwise the row the event makes is written by `land`, conditional on the row still being at
 * the number read, with the event's marker last. A batch whose guard refuses it writes nothing and dies, and the
 * projection hands the event again: the second time the row is read as it now is. `rows` reads one organization's
 * rows only, filtered in SQL.
 *
 * **Gotchas**
 *
 * A database that cannot be reached is a `StorageUnavailable`, which the projection's batch dies with, so the event
 * is handed again; a row that does not decode is a defect naming the step.
 *
 * @category constructors
 */
export const projectionRows = Effect.fnUntraced(function* <T>(source: {
  readonly projection: string
  readonly state: S.Codec<T, string>
}): Effect.fn.Return<ProjectionRows<T>, never, D1 | Drizzle | D1Client.D1Client> {
  const { projection, state } = source
  const { batch } = yield* D1
  const query = yield* drizzleReads

  const atPlace = ({ organizationId, stream }: { readonly organizationId: string; readonly stream: string }) =>
    and(
      eq(knowledgeRow.organizationId, organizationId),
      eq(knowledgeRow.projection, projection),
      eq(knowledgeRow.stream, stream)
    )

  const stored = SqlSchema.findOneOption({
    Request: S.Struct({ organizationId: OrganizationId, stream: S.String }),
    Result: S.Struct({ seq: S.Int, state }),
    execute: (place) =>
      query((db) =>
        db.select({ seq: knowledgeRow.seq, state: knowledgeRow.state }).from(knowledgeRow).where(atPlace(place))
      )
  })
  const ofOrganization = SqlSchema.findAll({
    Request: OrganizationId,
    Result: S.Struct({ stream: S.String, state }),
    execute: (organizationId) =>
      query((db) =>
        db
          .select({ stream: knowledgeRow.stream, state: knowledgeRow.state })
          .from(knowledgeRow)
          .where(and(eq(knowledgeRow.organizationId, organizationId), eq(knowledgeRow.projection, projection)))
      )
  })

  // The first row of a stream, when none was read: a row stored since is left as it is.
  const first = yield* Drizzle.statement({
    Request: S.Struct({ organizationId: OrganizationId, stream: S.String, seq: S.Int, state }),
    Result: NoRows,
    build: ({ request: { organizationId, stream, seq, state }, db }) =>
      db.insert(knowledgeRow).values({ organizationId, projection, stream, seq, state }).onConflictDoNothing()
  })
  // The row the event makes, over a row still at the number read: a row moved since, or none there, is not touched.
  const next = yield* Drizzle.statement({
    Request: S.Struct({ organizationId: OrganizationId, stream: S.String, seq: S.Int, expected: S.Int, state }),
    Result: NoRows,
    build: ({ request: { organizationId, stream, seq, expected, state }, db }) =>
      db
        .update(knowledgeRow)
        .set({ seq, state })
        .where(and(atPlace({ organizationId, stream }), eq(knowledgeRow.seq, expected)))
  })
  // The guard: the marker's number is the row's, read back only when the row now holds this event.
  const mark = yield* Drizzle.statement({
    Request: S.Struct({ organizationId: OrganizationId, stream: S.String, seq: S.Int }),
    Result: NoRows,
    build: ({ request: { organizationId, stream, seq }, db }) =>
      db.insert(knowledgeProjectionMarker).values({
        projection,
        stream,
        seq: sql`(SELECT ${knowledgeRow.seq} FROM ${knowledgeRow} WHERE ${knowledgeRow.organizationId} = ${organizationId} AND ${knowledgeRow.projection} = ${projection} AND ${knowledgeRow.stream} = ${stream} AND ${knowledgeRow.seq} = ${seq})`
      })
  })

  const read: ProjectionRows<T>["read"] = (place) => stored(place)

  const all: ProjectionRows<T>["all"] = (organizationId) => ofOrganization(organizationId)

  const landBeside: ProjectionRows<T>["landBeside"] = Effect.fn("KnowledgeRows.land")(function* (write: {
    readonly landing: Landing<T>
    readonly beside: ReadonlyArray<Beside>
  }): Effect.fn.Return<void, D1Error | S.SchemaError> {
    const { organizationId, stream, seq, state } = write.landing
    const row = O.match(write.landing.expected, {
      onNone: () => first({ organizationId, stream, seq, state }),
      onSome: (expected) => next({ organizationId, stream, seq, expected, state })
    })
    yield* batch([row, ...write.beside, mark({ organizationId, stream, seq })])
  })

  const land: ProjectionRows<T>["land"] = (landing) => landBeside({ landing, beside: [] })

  const write: RowStore<T>["write"] = Effect.fn("KnowledgeRows.write")(function* ({
    organizationId,
    stream,
    seq,
    update
  }): Effect.fn.Return<void, StorageUnavailable> {
    const found = yield* read({ organizationId, stream }).pipe(refused({ step: "KnowledgeRows.write", during: "Read" }))
    if (O.exists(found, (row) => row.seq >= seq)) return
    const expected = O.map(found, (row) => row.seq)
    yield* land({ organizationId, stream, seq, expected, state: update(O.map(found, (row) => row.state)) }).pipe(
      refused({ step: "KnowledgeRows.write", during: "Write" })
    )
  })

  const rows: RowStore<T>["rows"] = (organizationId) =>
    all(organizationId).pipe(
      Effect.map(A.map((row) => row.state)),
      refused({ step: "KnowledgeRows.rows", during: "Read" }),
      Effect.withSpan("KnowledgeRows.rows")
    )

  return { store: { write, rows }, read, all, land, landBeside }
})
