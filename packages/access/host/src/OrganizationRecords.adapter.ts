/**
 * Writer admission and closing are competing conditional inserts on the same D1 primary. Neither relies on
 * a cached session or a previous read. A writer keeps its own ticket until its effects have finished.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { and, asc, eq, exists, isNull, notExists, sql } from "drizzle-orm"

import { D1, NoRows } from "@beep/d1/D1"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import {
  DepartureRequest,
  OrganizationRecordKey,
  OrganizationRecords,
  OwnedAggregate
} from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { organization } from "./Organization.table.ts"
import { organizationDeparture } from "./OrganizationDeparture.table.ts"
import { organizationRecord } from "./OrganizationRecord.table.ts"
import { organizationWriter } from "./OrganizationWriter.table.ts"
import { Writer } from "./internal/organizationWriter.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

const sameDeparture = ({ db, request }: { readonly db: DrizzleBuilders; readonly request: DepartureRequest.Encoded }) =>
  db
    .select({ organizationId: organizationDeparture.organizationId })
    .from(organizationDeparture)
    .where(
      and(
        eq(organizationDeparture.organizationId, request.organizationId),
        eq(organizationDeparture.slug, request.slug)
      )
    )

const beginAt = (trial: boolean) =>
  Drizzle.statement({
    Request: DepartureRequest,
    Result: NoRows,
    build: ({ db, request }) =>
      db
        .insert(organizationDeparture)
        .select(
          db
            .select({
              organizationId: organization.id,
              slug: sql<string>`${request.slug}`.as("slug"),
              running: sql<number>`0`.as("running"),
              repositoryId: sql<null>`NULL`.as("repositoryId"),
              recorded: sql<number>`0`.as("recorded")
            })
            .from(organization)
            .where(
              and(
                eq(organization.id, request.organizationId),
                trial ? undefined : eq(organization.slug, request.slug),
                notExists(
                  db
                    .select({ one: sql`1` })
                    .from(organizationWriter)
                    .where(eq(organizationWriter.organizationId, request.organizationId))
                )
              )
            )
        )
        .onConflictDoNothing({ target: organizationDeparture.organizationId })
  })

/**
 * Use only while the trial transaction holds the lock on the matching PostgreSQL slug.
 * On that stage D1 holds the original founding slug and the product foreign keys.
 *
 * @category constructors
 */
export const closeAtTrial = Effect.gen(function* () {
  const { run } = yield* D1
  const begin = yield* beginAt(true)
  return (request: DepartureRequest) =>
    run(begin(request)).pipe(writeRefused("OrganizationRecords.closeAtTrial"), Effect.asVoid)
})

/**
 * Serialize retries. A retry after the final rewrite must never append a new departure event, even
 * when the PostgreSQL or D1 sweep failed. The checkpoint disappears with the organization's anchor.
 *
 * @category constructors
 */
export const departureRun = Effect.gen(function* () {
  const { run } = yield* D1
  const matches = (request: DepartureRequest.Encoded) =>
    and(eq(organizationDeparture.organizationId, request.organizationId), eq(organizationDeparture.slug, request.slug))
  const take = yield* Drizzle.statement({
    Request: DepartureRequest,
    Result: S.Array(S.Struct({ recorded: S.Literals([0, 1]), repositoryId: S.OptionFromNullOr(S.NonEmptyString) })),
    build: ({ db, request }) =>
      db
        .update(organizationDeparture)
        .set({ running: 1 })
        .where(and(matches(request), eq(organizationDeparture.running, 0)))
        .returning({ recorded: organizationDeparture.recorded, repositoryId: organizationDeparture.repositoryId })
  })
  const update = (fields: { readonly running: 0 } | { readonly recorded: 1 }) =>
    Drizzle.statement({
      Request: DepartureRequest,
      Result: NoRows,
      build: ({ db, request }) =>
        db
          .update(organizationDeparture)
          .set(fields)
          .where(and(matches(request), eq(organizationDeparture.running, 1)))
    })
  const pin = yield* Drizzle.statement({
    Request: S.Struct({ request: DepartureRequest, repositoryId: S.NonEmptyString }),
    Result: S.Array(S.Struct({ repositoryId: S.NonEmptyString })),
    build: ({ db, request: { request, repositoryId } }) =>
      db
        .update(organizationDeparture)
        .set({ repositoryId })
        .where(and(matches(request), eq(organizationDeparture.running, 1), isNull(organizationDeparture.repositoryId)))
        .returning({ repositoryId: organizationDeparture.repositoryId })
  })
  const save = yield* update({ recorded: 1 })
  const release = yield* update({ running: 0 })
  return <Value, E, R>({
    request,
    execute
  }: {
    readonly request: DepartureRequest
    readonly execute: (step: {
      readonly recorded: boolean
      readonly repositoryId: O.Option<string>
      readonly saveRepository: (repositoryId: string) => Effect.Effect<void, StorageUnavailable>
      readonly checkpoint: Effect.Effect<void, StorageUnavailable>
    }) => Effect.Effect<Value, E, R>
  }): Effect.Effect<O.Option<Value>, E | StorageUnavailable, R> =>
    Effect.acquireUseRelease(
      run(take(request)).pipe(writeRefused("OrganizationRecords.take"), Effect.map(A.head)),
      (claimed) =>
        O.isNone(claimed)
          ? Effect.succeedNone
          : Effect.asSome(
              execute({
                recorded: claimed.value.recorded === 1,
                repositoryId: claimed.value.repositoryId,
                saveRepository: (repositoryId) =>
                  run(pin({ request, repositoryId })).pipe(
                    writeRefused("OrganizationRecords.pin"),
                    Effect.flatMap((rows) =>
                      A.isReadonlyArrayNonEmpty(rows) && rows[0].repositoryId === repositoryId
                        ? Effect.void
                        : Effect.fail(StorageUnavailable.make({ during: "Write" }))
                    )
                  ),
                checkpoint: run(save(request)).pipe(writeRefused("OrganizationRecords.save"), Effect.asVoid)
              })
            ),
      (claimed) =>
        O.isNone(claimed)
          ? Effect.void
          : run(release(request)).pipe(writeRefused("OrganizationRecords.release"), Effect.asVoid)
    )
})

const admission = (founding: boolean) =>
  Drizzle.statement({
    Request: Writer,
    Result: S.Array(S.Struct({ ticket: S.NonEmptyString })),
    build: ({ db, request }) =>
      db
        .insert(organizationWriter)
        .select(
          db
            .select({
              organizationId: sql<string>`${request.organizationId}`.as("organizationId"),
              ticket: sql<string>`${request.ticket}`.as("ticket")
            })
            .from(sql`(SELECT 1)`)
            .where(
              and(
                founding
                  ? undefined
                  : exists(
                      db
                        .select({ id: organization.id })
                        .from(organization)
                        .where(eq(organization.id, request.organizationId))
                    ),
                notExists(
                  db
                    .select({ one: sql`1` })
                    .from(organizationDeparture)
                    .where(eq(organizationDeparture.organizationId, request.organizationId))
                )
              )
            )
        )
        .returning({ ticket: organizationWriter.ticket })
  })
const writerStatements = Effect.gen(function* () {
  const admit = yield* admission(false)
  const found = yield* admission(true)
  const leave = yield* Drizzle.statement({
    Request: Writer,
    Result: NoRows,
    build: ({ db, request }) =>
      db
        .delete(organizationWriter)
        .where(
          and(
            eq(organizationWriter.organizationId, request.organizationId),
            eq(organizationWriter.ticket, request.ticket)
          )
        )
  })
  const begin = yield* beginAt(false)
  const confirmed = yield* Drizzle.statement({
    Request: DepartureRequest,
    Result: S.Array(S.Struct({ organizationId: OrganizationId })),
    build: sameDeparture
  })
  return { admit, found, leave, begin, confirmed }
})

const recordStatements = Effect.gen(function* () {
  const rememberKeys = yield* Drizzle.statement({
    Request: S.Array(OrganizationRecordKey),
    Result: NoRows,
    // Ignore an exact replay only. The unique (aggregate, instance) index rejects an ownership change.
    build: ({ db, request }) =>
      db
        .insert(organizationRecord)
        .values(A.fromIterable(request))
        .onConflictDoNothing({
          target: [organizationRecord.organizationId, organizationRecord.aggregate, organizationRecord.instance]
        })
  })
  const list = yield* Drizzle.statement({
    Request: S.Struct({ request: DepartureRequest, aggregate: OwnedAggregate }),
    Result: S.Array(OrganizationRecordKey),
    build: ({ db, request: { request, aggregate } }) =>
      db
        .select()
        .from(organizationRecord)
        .where(
          and(
            eq(organizationRecord.organizationId, request.organizationId),
            eq(organizationRecord.aggregate, aggregate),
            exists(sameDeparture({ db, request }))
          )
        )
        .orderBy(asc(organizationRecord.instance))
        .limit(64)
  })
  const forget = yield* Drizzle.statement({
    Request: S.Struct({ request: DepartureRequest, key: OrganizationRecordKey }),
    Result: NoRows,
    build: ({ db, request: { request, key } }) =>
      db
        .delete(organizationRecord)
        .where(
          and(
            eq(organizationRecord.organizationId, request.organizationId),
            eq(organizationRecord.organizationId, key.organizationId),
            eq(organizationRecord.aggregate, key.aggregate),
            eq(organizationRecord.instance, key.instance),
            exists(sameDeparture({ db, request }))
          )
        )
  })
  return { rememberKeys, list, forget }
})

/**
 * One shared list for every model. Lost acknowledgements leave the same page available for the next run.
 *
 * @category layers
 */
export const OrganizationRecordsD1: Layer.Layer<OrganizationRecords, never, D1 | D1Client.D1Client> = Layer.effect(
  OrganizationRecords,
  Effect.gen(function* () {
    const { batch, run } = yield* D1
    const { admit, found, leave, begin, confirmed } = yield* writerStatements
    const { rememberKeys, list, forget } = yield* recordStatements
    const write: OrganizationRecordsShape["write"] = ({ organizationId, run: operation, founding }) =>
      Effect.suspend(() => {
        const writer = Writer.make({ organizationId, ticket: SecureRandom.uuidV4Unsafe() })
        return Effect.acquireUseRelease(
          run(founding === true ? found(writer) : admit(writer)).pipe(
            writeRefused("OrganizationRecords.admit"),
            Effect.map(A.isReadonlyArrayNonEmpty)
          ),
          (admitted) => (admitted ? Effect.asSome(operation) : Effect.succeedNone),
          (admitted) =>
            admitted ? run(leave(writer)).pipe(writeRefused("OrganizationRecords.leave"), Effect.asVoid) : Effect.void
        )
      })
    const close: OrganizationRecordsShape["close"] = Effect.fn("OrganizationRecords.close")(function* (
      request: DepartureRequest
    ): Effect.fn.Return<boolean, StorageUnavailable> {
      const [, rows] = yield* batch([begin(request), confirmed(request)]).pipe(
        writeRefused("OrganizationRecords.close")
      )
      return A.isReadonlyArrayNonEmpty(rows)
    })
    // Three parameters per address, under D1's limit of 100 per statement.
    const remember: OrganizationRecordsShape["remember"] = (keys) =>
      Effect.forEach(A.chunksOf(keys, 32), (part) => run(rememberKeys(part)), { concurrency: 1, discard: true }).pipe(
        writeRefused("OrganizationRecords.remember")
      )
    const page: OrganizationRecordsShape["page"] = (input) =>
      run(list(input)).pipe(readRefused("OrganizationRecords.page"))
    const acknowledge: OrganizationRecordsShape["acknowledge"] = (input) =>
      run(forget(input)).pipe(writeRefused("OrganizationRecords.acknowledge"), Effect.asVoid)
    const closed: OrganizationRecordsShape["closed"] = (request) =>
      run(confirmed(request)).pipe(readRefused("OrganizationRecords.closed"), Effect.map(A.isReadonlyArrayNonEmpty))
    return OrganizationRecords.of({ remember, write, close, closed, page, acknowledge })
  })
).pipe(Layer.provide(Drizzle.layer))
