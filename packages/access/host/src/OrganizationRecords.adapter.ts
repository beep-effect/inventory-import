/**
 * Writer admission and closing are competing conditional inserts on the same D1 primary. Neither relies on
 * a cached session or a previous read. A writer keeps its own ticket until its effects have finished.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { and, asc, eq, exists, gt, isNull, lte, notExists, or, sql } from "drizzle-orm"

import { D1, NoRows } from "@beep/d1/D1"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import {
  DepartureRequest,
  DepartureStatus,
  HistoricalAddress,
  OrganizationRecordKey,
  OrganizationRecords,
  OwnedAggregate,
  unknownOwner
} from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { organization } from "./Organization.table.ts"
import { organizationDeparture } from "./OrganizationDeparture.table.ts"
import { organizationRecord } from "./OrganizationRecord.table.ts"
import { organizationWriter } from "./OrganizationWriter.table.ts"
import { Writer, boundedWrite, releaseWriter } from "./internal/organizationWriter.ts"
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

// Give a lost RPC an hour to finish. All named streams still require a probe before erasure.
const activeWriter = or(
  isNull(organizationWriter.admittedAt),
  gt(organizationWriter.admittedAt, sql`unixepoch() - 3600`)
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
              holder: sql<null>`NULL`.as("holder"),
              expiresAt: sql<number>`0`.as("expiresAt"),
              unresolved: sql<null>`NULL`.as("unresolved"),
              abandoned:
                sql<number>`(SELECT count(DISTINCT ${organizationWriter.ticket}) FROM ${organizationWriter} WHERE ${organizationWriter.organizationId} = ${request.organizationId})`.as(
                  "abandoned"
                ),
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
                    .where(and(eq(organizationWriter.organizationId, request.organizationId), activeWriter))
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
  const claimFields = { request: DepartureRequest, holder: S.NonEmptyString }
  const current = ({ request, holder }: { readonly request: DepartureRequest.Encoded; readonly holder: string }) =>
    and(
      matches(request),
      eq(organizationDeparture.holder, holder),
      gt(organizationDeparture.expiresAt, sql`unixepoch()`)
    )
  const deadline = sql<number>`unixepoch() + 600`
  const take = yield* Drizzle.statement({
    Request: S.Struct(claimFields),
    Result: S.Array(
      S.Struct({
        recorded: S.Literals([0, 1]),
        repositoryId: S.OptionFromNullOr(S.NonEmptyString),
        unresolved: S.OptionFromNullOr(S.Natural),
        abandoned: S.Natural
      })
    ),
    build: ({ db, request: { request, holder } }) =>
      db
        .update(organizationDeparture)
        .set({ holder, expiresAt: deadline })
        .where(
          and(
            matches(request),
            or(isNull(organizationDeparture.holder), lte(organizationDeparture.expiresAt, sql`unixepoch()`))
          )
        )
        .returning({
          recorded: organizationDeparture.recorded,
          repositoryId: organizationDeparture.repositoryId,
          unresolved: organizationDeparture.unresolved,
          abandoned: organizationDeparture.abandoned
        })
  })
  const Change = S.TaggedUnion({
    Pin: { repositoryId: S.NonEmptyString },
    Fill: { unresolved: S.Natural },
    Renew: {},
    Record: {},
    Release: {}
  })
  type Change = typeof Change.Type
  const update = yield* Drizzle.statement({
    Request: S.Struct({ ...claimFields, change: Change }),
    Result: S.Array(S.Struct({ organizationId: OrganizationId })),
    build: ({ db, request }) => {
      const fields = Change.match(request.change, {
        Release: () => ({ holder: null, expiresAt: 0 }),
        Record: () => ({ recorded: 1 }),
        Fill: ({ unresolved }) => ({ unresolved }),
        Pin: ({ repositoryId }) => ({ repositoryId }),
        Renew: () => ({ expiresAt: deadline })
      })
      return db
        .update(organizationDeparture)
        .set(fields)
        .where(current(request))
        .returning({ organizationId: organizationDeparture.organizationId })
    }
  })
  return <Value, E, R>({
    request,
    execute
  }: {
    readonly request: DepartureRequest
    readonly execute: (step: {
      readonly holder: string
      readonly abandoned: number
      readonly unresolved: O.Option<number>
      readonly recorded: boolean
      readonly repositoryId: O.Option<string>
      readonly saveRepository: (repositoryId: string) => Effect.Effect<void, StorageUnavailable>
      readonly filled: (unresolved: number) => Effect.Effect<void, StorageUnavailable>
      readonly checkpoint: Effect.Effect<void, StorageUnavailable>
      readonly renew: Effect.Effect<void, StorageUnavailable>
    }) => Effect.Effect<Value, E, R>
  }): Effect.Effect<O.Option<Value>, E | StorageUnavailable, R> =>
    Effect.suspend(() => {
      const claim = { request, holder: SecureRandom.uuidV4Unsafe() }
      const change = (change: Change) =>
        run(update({ ...claim, change })).pipe(
          writeRefused("OrganizationRecords.update"),
          Effect.filterOrFail(A.isReadonlyArrayNonEmpty, () => StorageUnavailable.make({ during: "Write" })),
          Effect.asVoid
        )
      return Effect.acquireUseRelease(
        run(take(claim)).pipe(writeRefused("OrganizationRecords.take"), Effect.map(A.head)),
        (claimed) =>
          O.isNone(claimed)
            ? Effect.succeedNone
            : Effect.asSome(
                execute({
                  ...claimed.value,
                  holder: claim.holder,
                  recorded: claimed.value.recorded === 1,
                  saveRepository: (repositoryId) => change(Change.cases.Pin.make({ repositoryId })),
                  filled: (unresolved) => change(Change.cases.Fill.make({ unresolved })),
                  checkpoint: change(Change.cases.Record.make({})),
                  renew: change(Change.cases.Renew.make({}))
                })
              ),
        (claimed) =>
          O.isNone(claimed)
            ? Effect.void
            : run(update({ ...claim, change: Change.cases.Release.make({}) })).pipe(
                writeRefused("OrganizationRecords.release"),
                Effect.asVoid
              )
      )
    })
})

const admission = (founding: boolean) =>
  Drizzle.statement({
    Request: S.Struct({ ...Writer.fields, reads: S.String.pipe(S.NonEmptyArray, S.fromJsonString) }),
    Result: S.Array(S.Struct({ ticket: S.NonEmptyString })),
    build: ({ db, request }) =>
      db
        .insert(organizationWriter)
        .select(
          db
            .select({
              organizationId: sql<string>`${request.organizationId}`.as("organizationId"),
              ticket: sql<string>`${request.ticket}`.as("ticket"),
              admittedAt: sql<number>`unixepoch()`.as("admittedAt"),
              stream: sql<string>`value`.as("stream")
            })
            .from(sql`json_each(${request.reads})`)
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
        // Replaying the same admission after a lost reply still has to pass the open check.
        // Only this attempt's own rows can conflict. The mutation runs once, after admission.
        .onConflictDoUpdate({
          target: [organizationWriter.organizationId, organizationWriter.stream, organizationWriter.ticket],
          set: { admittedAt: sql`unixepoch()` }
        })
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

const leased = ({
  db,
  request,
  holder
}: {
  readonly db: DrizzleBuilders
  readonly request: DepartureRequest.Encoded
  readonly holder: string
}) =>
  db
    .select({ id: organizationDeparture.organizationId })
    .from(organizationDeparture)
    .where(
      and(
        eq(organizationDeparture.organizationId, request.organizationId),
        eq(organizationDeparture.slug, request.slug),
        eq(organizationDeparture.holder, holder),
        gt(organizationDeparture.expiresAt, sql`unixepoch()`)
      )
    )
const settlementStatements = Effect.gen(function* () {
  const next = yield* Drizzle.statement({
    Request: S.Struct({ request: DepartureRequest, holder: S.NonEmptyString }),
    Result: S.Array(S.Struct({ stream: S.NonEmptyString })),
    build: ({ db, request: { request, holder } }) =>
      db
        .selectDistinct({ stream: organizationWriter.stream })
        .from(organizationWriter)
        .where(
          and(
            eq(organizationWriter.organizationId, request.organizationId),
            gt(organizationWriter.stream, ""),
            exists(leased({ db, request, holder }))
          )
        )
        .orderBy(asc(organizationWriter.stream))
        .limit(9)
  })
  const done = yield* Drizzle.statement({
    Request: S.Struct({ request: DepartureRequest, holder: S.NonEmptyString, stream: S.NonEmptyString }),
    Result: NoRows,
    build: ({ db, request: { request, holder, stream } }) =>
      db
        .delete(organizationWriter)
        .where(
          and(
            eq(organizationWriter.organizationId, request.organizationId),
            eq(organizationWriter.stream, stream),
            exists(leased({ db, request, holder }))
          )
        )
  })
  const current = yield* Drizzle.statement({
    Request: DepartureRequest,
    Result: S.Array(S.Struct({ slug: S.String })),
    build: ({ db, request }) =>
      db.select({ slug: organization.slug }).from(organization).where(eq(organization.id, request.organizationId))
  })
  const removed = yield* Drizzle.statement({
    Request: DepartureRequest,
    Result: S.Array(S.Struct({ instance: S.String })),
    build: ({ db, request }) =>
      db
        .select({ instance: organizationRecord.instance })
        .from(organizationRecord)
        .where(
          and(
            eq(organizationRecord.organizationId, request.organizationId),
            eq(organizationRecord.aggregate, "Organization"),
            eq(organizationRecord.instance, request.organizationId),
            eq(organizationRecord.acknowledged, 2)
          )
        )
  })
  return { next, done, current, removed }
})

const recordStatements = Effect.gen(function* () {
  const rememberKeys = yield* Drizzle.statement({
    Request: S.Array(S.Struct({ ...HistoricalAddress.fields })),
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
  const count = yield* Drizzle.statement({
    Request: S.Void,
    Result: S.Array(S.Struct({ total: S.Natural })),
    build: ({ db }) =>
      db
        .select({ total: sql<number>`count(*)`.as("total") })
        .from(organizationRecord)
        .where(eq(organizationRecord.organizationId, unknownOwner))
  })
  const list = yield* Drizzle.statement({
    Request: S.Struct({
      request: DepartureRequest,
      aggregate: S.OptionFromOptionalKey(OwnedAggregate),
      pass: S.Natural
    }),
    Result: S.Array(OrganizationRecordKey),
    build: ({ db, request: { request, aggregate, pass } }) =>
      db
        .select({
          organizationId: organizationRecord.organizationId,
          aggregate: organizationRecord.aggregate,
          instance: organizationRecord.instance
        })
        .from(organizationRecord)
        .where(
          and(
            eq(organizationRecord.organizationId, request.organizationId),
            ...O.fromUndefinedOr(aggregate).pipe(
              O.map((name) => eq(organizationRecord.aggregate, name)),
              O.toArray
            ),
            eq(organizationRecord.acknowledged, pass - 1),
            exists(sameDeparture({ db, request }))
          )
        )
        .orderBy(asc(sql`${organizationRecord.aggregate} || '/' || ${organizationRecord.instance}`))
        .limit(64)
  })
  const forget = yield* Drizzle.statement({
    Request: S.Struct({
      request: DepartureRequest,
      key: OrganizationRecordKey,
      pass: S.Natural,
      holder: S.OptionFromOptionalKey(S.String)
    }),
    Result: NoRows,
    build: ({ db, request: { request, key, pass, holder } }) =>
      db
        .update(organizationRecord)
        .set({ acknowledged: pass })
        .where(
          and(
            eq(organizationRecord.organizationId, request.organizationId),
            eq(organizationRecord.organizationId, key.organizationId),
            eq(organizationRecord.aggregate, key.aggregate),
            eq(organizationRecord.instance, key.instance),
            eq(organizationRecord.acknowledged, pass - 1),
            exists(
              O.fromUndefinedOr(holder).pipe(
                O.match({
                  onNone: () => sameDeparture({ db, request }),
                  onSome: (holder) => leased({ db, request, holder })
                })
              )
            )
          )
        )
  })
  return { rememberKeys, list, forget, count }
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
    const { rememberKeys, list, forget, count } = yield* recordStatements
    const retry = <A>(effect: Effect.Effect<A, StorageUnavailable>) =>
      effect.pipe(Effect.retry({ times: 2, schedule: Schedule.exponential("25 millis") }))
    // Even a replay of a partially acknowledged batch is safe. Only exact ownership tuples conflict.
    const remember: OrganizationRecordsShape["remember"] = (keys) =>
      Effect.forEach(
        A.chunksOf(keys, 24),
        (part) => run(rememberKeys(part)).pipe(writeRefused("OrganizationRecords.remember"), retry),
        { concurrency: 1, discard: true }
      )
    const write: OrganizationRecordsShape["write"] = ({ organizationId, run: operation, founding, reads, addresses }) =>
      Effect.suspend(() => {
        const writer = Writer.make({ organizationId, ticket: SecureRandom.uuidV4Unsafe() })
        const named = O.fromUndefinedOr(reads).pipe(
          O.map((streams) => A.dedupe(streams)),
          O.filter(A.isArrayNonEmpty)
        )
        const acquire = run(
          (founding === true ? found : admit)({
            organizationId,
            ticket: writer.ticket,
            reads: O.isSome(named) ? named.value : [""]
          })
        ).pipe(writeRefused("OrganizationRecords.admit"), retry, Effect.map(A.isReadonlyArrayNonEmpty))
        const committed = O.fromUndefinedOr(addresses)
        const execute = operation.pipe(
          Effect.result,
          boundedWrite,
          Effect.flatMap((result) => {
            if (Result.isFailure(result) || O.isNone(committed))
              return Effect.succeed({ result, retain: Result.isFailure(result) && O.isSome(named) })
            return remember(committed.value(result.success)).pipe(
              Effect.as({ result, retain: false }),
              Effect.catchTag("StorageUnavailable", () =>
                Effect.logWarning("Keeping writer streams for departure after an unconfirmed directory write").pipe(
                  Effect.as({ result, retain: true })
                )
              )
            )
          })
        )
        return Effect.acquireUseRelease(
          acquire,
          (admitted) => (admitted ? Effect.asSome(execute) : Effect.succeedNone),
          (_, exit) =>
            Exit.isSuccess(exit) && O.isSome(exit.value) && !exit.value.value.retain
              ? run(leave(writer)).pipe(writeRefused("OrganizationRecords.leave"), releaseWriter)
              : Effect.void
        ).pipe(
          Effect.flatMap(
            O.match({
              onNone: () => Effect.succeedNone,
              onSome: ({ result }) => Effect.fromResult(result).pipe(Effect.asSome)
            })
          )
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
    const page: OrganizationRecordsShape["page"] = (input) =>
      run(list({ pass: 1, ...input, aggregate: O.fromUndefinedOr(input.aggregate) })).pipe(
        readRefused("OrganizationRecords.page")
      )
    const acknowledge: OrganizationRecordsShape["acknowledge"] = (input) =>
      run(forget({ pass: 1, ...input, holder: O.fromUndefinedOr(input.holder) })).pipe(
        writeRefused("OrganizationRecords.acknowledge"),
        Effect.asVoid
      )
    const closed: OrganizationRecordsShape["closed"] = (request) =>
      run(confirmed(request)).pipe(readRefused("OrganizationRecords.closed"), Effect.map(A.isReadonlyArrayNonEmpty))
    const unresolved: OrganizationRecordsShape["unresolved"] = run(count(undefined)).pipe(
      readRefused("OrganizationRecords.count"),
      Effect.map((rows) => A.reduce(rows, 0, (n, row) => n + row.total))
    )
    const { next, done, current, removed } = yield* settlementStatements
    const pending: OrganizationRecordsShape["pending"] = (input) =>
      run(next(input)).pipe(
        readRefused("OrganizationRecords.pending"),
        Effect.map((rows) => A.map(rows, (row) => row.stream))
      )
    const settled: OrganizationRecordsShape["settled"] = (input) =>
      run(done(input)).pipe(writeRefused("OrganizationRecords.settled"), Effect.asVoid)
    const reason: OrganizationRecordsShape["reason"] = Effect.fn("OrganizationRecords.reason")(function* (
      request: DepartureRequest
    ): Effect.fn.Return<DepartureStatus, StorageUnavailable> {
      const [active, erased] = yield* batch([current(request), removed(request)]).pipe(
        writeRefused("OrganizationRecords.reason")
      )
      if (A.isReadonlyArrayNonEmpty(active))
        return DepartureStatus.make({ reason: active[0].slug === request.slug ? "BusyWriter" : "WrongSlug" })
      return DepartureStatus.make({ reason: A.isReadonlyArrayNonEmpty(erased) ? "AlreadyRemoved" : "Missing" })
    })
    return OrganizationRecords.of({
      pending,
      settled,
      reason,
      unresolved,
      remember,
      write,
      close,
      closed,
      page,
      acknowledge
    })
  })
).pipe(Layer.provide(Drizzle.layer))
