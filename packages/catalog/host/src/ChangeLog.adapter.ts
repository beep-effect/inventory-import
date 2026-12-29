/**
 * The change log on D1. Triggers on `itemRow` write it; this adapter only opens, reads, acknowledges and prunes it.
 * What must be read at one moment is read in one batch, which D1 runs as one transaction.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { and, asc, eq, gt, gte, inArray, lt, lte, sql } from "drizzle-orm"

import { D1, NoRows } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { organization } from "@inventory/access-host/Organization.table"
import { comparisonDigest } from "@inventory/catalog-contract/Comparison/ComparisonDigest.rules"
import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead, SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { ChangeLogShape } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { UnreadableItem } from "@inventory/catalog-domain/Comparison/UnreadableItem.rejection"
import { LogEntry, LogPage } from "@inventory/catalog-domain/Comparison/values/LogPage.value"
import { itemInstanceOf } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { changeLogEntry } from "./ChangeLogEntry.table.ts"
import { changeLogHead } from "./ChangeLogHead.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { changeLogRows } from "./internal/changeLogRows.ts"
import { $I } from "./internal/identity.ts"
import { storageRefused } from "./internal/storage.ts"

/** An entry as D1 answers it. Its record and SKU are still text, so one that cannot be read keeps its position. */
const RawEntry = S.toEncoded(changeLogRows.changeLogEntry)
type RawEntry = typeof RawEntry.Type

/** The change an entry holds, its record and its SKU read by the contract's own schemas. */
const StoredChange = S.Union([
  S.Struct({ ...ComparisonChange.cases.Upsert.fields, fields: ItemFields.FromJson }),
  S.Struct(ComparisonChange.cases.Delete.fields)
]).pipe(
  S.toTaggedUnion("kind"),
  S.decodeTo(S.toType(ComparisonChange)),
  $I.annotate("StoredChange", { description: "The change a row of changeLogEntry holds" })
)
const changeOf = S.decodeUnknownOption(StoredChange)

const entryOf = (raw: RawEntry): LogEntry =>
  O.match(changeOf(raw), {
    onNone: () => LogEntry.cases.Unreadable.make({ position: LogPosition.make(raw.position) }),
    onSome: (change) => LogEntry.cases.Readable.make({ change })
  })

/** An item's key and record as stored. */
class StoredRecord extends S.Opaque<StoredRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    item: S.String.annotateKey({ description: "The item's instance" }),
    fields: S.String.annotateKey({ description: "The item's record as JSON text" })
  }).pipe($I.annotate("StoredRecord", { description: "An item's key and record as stored" }))
) {}

/**
 * The items of the records given. One that cannot be read, or whose SKU is not the one it is stored under, refuses
 * them all: a walk by SKU would pass over it.
 */
const itemsOf = Effect.fnUntraced(function* (input: {
  readonly organizationId: OrganizationId
  readonly records: ReadonlyArray<StoredRecord>
}): Effect.fn.Return<ReadonlyArray<ItemFields>, UnreadableItem> {
  const { organizationId, records } = input
  return yield* Effect.forEach(
    records,
    ({ item, fields }) =>
      pipe(
        ItemFields.FromJson.decodeOption(fields),
        O.filter(({ sku }) => itemInstanceOf({ organizationId, sku }) === item),
        Effect.fromOption,
        Effect.mapError(() => UnreadableItem.make({}))
      ),
    { concurrency: 1 }
  )
})

const Take = S.Natural

/**
 * `ChangeLog` on D1.
 *
 * **Gotchas**
 *
 * `cut` holds every item of the organization in memory to hash them.
 *
 * @category layers
 */
export const ChangeLogD1: Layer.Layer<ChangeLog, never, D1 | D1Client.D1Client | Digest.Digest> = Layer.effect(
  ChangeLog,
  Effect.gen(function* () {
    const { run, batch } = yield* D1
    const digest = yield* Digest.Digest

    const listed = yield* Drizzle.statement({
      Request: S.Struct({ after: S.OptionFromNullOr(OrganizationId), take: Take }),
      Result: S.Array(S.Struct({ organizationId: OrganizationId })),
      build: ({ db, request }) =>
        db
          .select({ organizationId: changeLogHead.organizationId })
          .from(changeLogHead)
          .where(gt(changeLogHead.organizationId, sql`coalesce(${request.after}, '')`))
          .orderBy(asc(changeLogHead.organizationId))
          .limit(request.take)
    })
    const headOf = yield* Drizzle.statement({
      Request: OrganizationId,
      Result: S.Array(ScopeHead),
      build: ({ db, request }) =>
        db
          .select({
            organizationId: changeLogHead.organizationId,
            source: changeLogHead.source,
            position: changeLogHead.position
          })
          .from(changeLogHead)
          .where(eq(changeLogHead.organizationId, request))
    })
    // The organization's own row is the source, so one that is gone gets no log.
    const make = yield* Drizzle.statement({
      Request: OrganizationId,
      Result: NoRows,
      build: ({ db, request }) =>
        db
          .insert(changeLogHead)
          .select(
            db
              .select({
                organizationId: organization.id,
                source: sql<string>`lower(hex(randomblob(16)))`.as("source"),
                position: sql<number>`0`.as("position"),
                acknowledged: sql<number>`0`.as("acknowledged")
              })
              .from(organization)
              .where(eq(organization.id, request))
          )
          .onConflictDoNothing({ target: changeLogHead.organizationId })
    })
    const entriesAfter = yield* Drizzle.statement({
      Request: S.Struct({ organizationId: OrganizationId, after: LogPosition, take: Take }),
      Result: S.Array(RawEntry),
      build: ({ db, request }) =>
        db
          .select()
          .from(changeLogEntry)
          .where(
            and(eq(changeLogEntry.organizationId, request.organizationId), gt(changeLogEntry.position, request.after))
          )
          .orderBy(asc(changeLogEntry.position))
          .limit(request.take)
    })
    // Only forward, only this log and never past its own latest change.
    const reach = yield* Drizzle.statement({
      Request: ScopeHead,
      Result: NoRows,
      build: ({ db, request }) =>
        db
          .update(changeLogHead)
          .set({ acknowledged: request.position })
          .where(
            and(
              eq(changeLogHead.organizationId, request.organizationId),
              eq(changeLogHead.source, request.source),
              lt(changeLogHead.acknowledged, request.position),
              gte(changeLogHead.position, request.position)
            )
          )
    })
    const drop = yield* Drizzle.statement({
      Request: S.Struct({ organizationId: OrganizationId, take: Take }),
      Result: S.Array(S.Struct({ position: LogPosition })),
      build: ({ db, request }) =>
        db
          .delete(changeLogEntry)
          .where(
            inArray(
              changeLogEntry.position,
              db
                .select({ position: changeLogEntry.position })
                .from(changeLogEntry)
                .innerJoin(changeLogHead, eq(changeLogHead.organizationId, changeLogEntry.organizationId))
                .where(
                  and(
                    eq(changeLogEntry.organizationId, request.organizationId),
                    lte(changeLogEntry.position, changeLogHead.acknowledged)
                  )
                )
                .orderBy(asc(changeLogEntry.position))
                .limit(request.take)
            )
          )
          .returning({ position: changeLogEntry.position })
    })
    const recordsAfter = yield* Drizzle.statement({
      Request: S.Struct({ organizationId: OrganizationId, after: S.OptionFromNullOr(S.String), take: Take }),
      Result: S.Array(StoredRecord),
      build: ({ db, request }) =>
        db
          .select({ item: itemRow.item, fields: itemRow.fields })
          .from(itemRow)
          .where(
            and(
              eq(itemRow.organizationId, request.organizationId),
              gt(itemRow.item, sql`coalesce(${request.after}, '')`)
            )
          )
          .orderBy(asc(itemRow.item))
          .limit(request.take)
    })
    const everyRecord = yield* Drizzle.statement({
      Request: OrganizationId,
      Result: S.Array(StoredRecord),
      build: ({ db, request }) =>
        db
          .select({ item: itemRow.item, fields: itemRow.fields })
          .from(itemRow)
          .where(eq(itemRow.organizationId, request))
    })

    const organizations: ChangeLogShape["organizations"] = (page) =>
      run(listed(page)).pipe(
        Effect.map(A.map(Struct.get("organizationId"))),
        storageRefused({ step: "ChangeLog.organizations", during: "Read" })
      )
    const head: ChangeLogShape["head"] = (id) =>
      run(headOf(id)).pipe(Effect.map(A.head), storageRefused({ step: "ChangeLog.head", during: "Read" }))
    const open: ChangeLogShape["open"] = (id) =>
      batch([make(id), headOf(id)]).pipe(
        Effect.map(([, heads]) => A.head(heads)),
        storageRefused({ step: "ChangeLog.open", during: "Write" })
      )
    const read: ChangeLogShape["read"] = (page) =>
      batch([headOf(page.organizationId), entriesAfter(page)]).pipe(
        Effect.map(([heads, entries]) =>
          O.map(A.head(heads), (at) => LogPage.make({ head: at, entries: A.map(entries, entryOf) }))
        ),
        storageRefused({ step: "ChangeLog.read", during: "Read" })
      )
    const acknowledge: ChangeLogShape["acknowledge"] = (reached) =>
      run(reach(reached)).pipe(Effect.asVoid, storageRefused({ step: "ChangeLog.acknowledge", during: "Write" }))
    const prune: ChangeLogShape["prune"] = (oldest) =>
      run(drop(oldest)).pipe(Effect.map(A.length), storageRefused({ step: "ChangeLog.prune", during: "Write" }))
    const scan: ChangeLogShape["scan"] = Effect.fn("ChangeLog.scan")(function* ({
      organizationId,
      after,
      take
    }): Effect.fn.Return<ReadonlyArray<ItemFields>, StorageUnavailable | UnreadableItem> {
      const from = O.map(after, (sku) => itemInstanceOf({ organizationId, sku }))
      const records = yield* run(recordsAfter({ organizationId, after: from, take })).pipe(
        storageRefused({ step: "ChangeLog.scan", during: "Read" })
      )
      return yield* itemsOf({ organizationId, records })
    })
    const cut: ChangeLogShape["cut"] = Effect.fn("ChangeLog.cut")(function* (organizationId): Effect.fn.Return<
      O.Option<SourceCut>,
      StorageUnavailable | UnreadableItem
    > {
      const [heads, records] = yield* batch([headOf(organizationId), everyRecord(organizationId)]).pipe(
        storageRefused({ step: "ChangeLog.cut", during: "Read" })
      )
      const at = A.head(heads)
      if (O.isNone(at)) return O.none()
      const items = yield* itemsOf({ organizationId, records })
      const hash = yield* comparisonDigest({ organizationId, items }).pipe(
        Effect.provideService(Digest.Digest, digest),
        Effect.mapError(() => UnreadableItem.make({}))
      )
      return O.some(SourceCut.make(Struct.assign(at.value, { count: items.length, digest: hash })))
    })
    return ChangeLog.of({ organizations, head, open, read, acknowledge, prune, scan, cut })
  })
).pipe(Layer.provide(Drizzle.layer))
