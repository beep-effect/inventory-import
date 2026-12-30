/**
 * The browser's copy of an organization's inventory. What the feed sends is kept apart from what was verified, so a
 * copy that is being filled again is never shown.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import { and, eq, inArray, notExists } from "drizzle-orm"

import type { Builders } from "@beep/pglite/Database"
import { Database, DatabaseFailure } from "@beep/pglite/Database"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { codecStatics } from "@beep/schema/Wire"

import { comparisonDigest } from "@inventory/catalog-contract/Comparison/ComparisonDigest.rules"
import { Coverage, CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import type { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { comparisonCheckpoint } from "./comparisonCheckpoint.ts"
import { comparisonCoverage } from "./comparisonCoverage.ts"
import { comparisonReplica } from "./comparisonReplica.ts"
import { comparisonRow } from "./comparisonRow.ts"
import { $I } from "./identity.ts"
import type { ItemRow, MarkerRow } from "./shapeMessage.ts"
import { FeedKind, FeedRow, ShapeMessage } from "./shapeMessage.ts"
import { shortenLog } from "./shortenLog.ts"

/** Whether this browser may still read the organization. Asked again inside every transaction. */
type Guard = Effect.Effect<void, DatabaseFailure>
type Stored = typeof comparisonReplica.$inferInsert

const MarkerText = S.fromJsonString(CoverageMarker).pipe(withStatics(codecStatics))
class Checkpoint extends S.Opaque<Checkpoint, { readonly brand: unique symbol }>()(
  S.Struct({
    handle: S.String.annotateKey({ description: "The feed the items came from" }),
    reached: S.String.annotateKey({ description: "How far that feed was read" }),
    organizationId: S.OptionFromNullOr(S.String).annotateKey({ description: "Unknown until the feed has named one" }),
    marker: CoverageMarker.pipe(S.fromJsonString, S.OptionFromNullOr).annotateKey({
      description: "The last marker received, if any"
    })
  }).pipe($I.annotate("Checkpoint", { description: "The place in the feed that the stored items cover" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeOption = S.decodeOption(this)
}
declare namespace Checkpoint {
  interface Encoded {
    readonly handle: string
    readonly reached: string
    readonly organizationId: string | null
    readonly marker: string | null
  }
}
const VerifiedAt = Coverage.cases.Verified.fields.verifiedAt.pipe(withStatics(codecStatics))

const refused = () => DatabaseFailure.make({ during: "Transaction" })
const query = Effect.mapError(refused)
// PostgreSQL takes at most 65,535 values in one statement.
const rowsAtOnce = 1000

/**
 * A place in the feed that the stored items cover.
 *
 * @category models
 */
export interface Place {
  readonly handle: string
  readonly offset: string
}

/**
 * One answer of the feed and the place it leads to.
 *
 * @category models
 */
export interface Batch extends Place {
  readonly messages: ReadonlyArray<ShapeMessage>
}

/**
 * What a check of the copy found
 *
 * **Details**
 *
 * `Behind`: the inventory or the feed is still moving. `Broken`: the copy claims to be complete and is not, so it must
 * be filled again.
 *
 * @see {@link Settled.Encoded} for the three words
 * @category models
 */
export const Settled = LiteralKit(["Verified", "Behind", "Broken"]).pipe(
  $I.annotate("Settled", { description: "What a check of the copy found" })
)
export type Settled = typeof Settled.Type
export declare namespace Settled {
  /**
   * The word itself, as it is written.
   *
   * @see {@link Settled} for what each word means
   * @category models
   */
  export type Encoded = Settled
}

/**
 * The verified items found, and how far they can be trusted.
 *
 * @category models
 */
export interface Compared {
  readonly coverage: Coverage
  readonly items: ReadonlyArray<ItemFields>
}

/**
 * What the copy does. Each operation is one or two transactions. The guard is asked at the start and the end of each,
 * and `apply` asks it once more between the items and their place.
 *
 * @category services
 */
export interface InventoryReplicaShape {
  /** Where to go on reading. None: from the start. */
  readonly resume: (guard: Guard) => Effect.Effect<O.Option<Place>, DatabaseFailure>
  /**
   * Stores an answer's items and its place together. False, and nothing stored, when the answer does not continue
   * what is stored: another feed without a refetch, or a second organization.
   */
  readonly apply: (input: { readonly batch: Batch; readonly guard: Guard }) => Effect.Effect<boolean, DatabaseFailure>
  /**
   * Compares the copy with the head of the inventory's own log, read after the copy was up to date. `at` is a moment
   * before that read.
   */
  readonly settle: (input: {
    readonly head: ScopeHead
    readonly at: DateTime.Utc
    readonly guard: Guard
  }) => Effect.Effect<Settled, DatabaseFailure>
  /** Forgets what the feed sent and its place. The verified items, their time and every draft stay. */
  readonly discard: (guard: Guard) => Effect.Effect<void, DatabaseFailure>
  /** The verified items under these SKU keys, with the coverage they belong to. */
  readonly compare: (input: {
    readonly skus: ReadonlyArray<string>
    readonly guard: Guard
  }) => Effect.Effect<Compared, DatabaseFailure>
}

// A place an older release wrote and this one cannot read is no place: the copy is read again from its start.
const checkpointOf = Effect.fnUntraced(function* (
  tx: Builders
): Effect.fn.Return<O.Option<Checkpoint>, DatabaseFailure> {
  const rows = yield* tx.select().from(comparisonCheckpoint).pipe(query)
  return A.head(rows).pipe(O.flatMap(Checkpoint.decodeOption))
})

const outdate = (tx: Builders) => tx.update(comparisonCoverage).set({ current: false }).pipe(query, Effect.asVoid)

const forget = Effect.fnUntraced(function* (tx: Builders): Effect.fn.Return<void, DatabaseFailure> {
  yield* tx.delete(comparisonCheckpoint).pipe(query)
  yield* tx.delete(comparisonReplica).pipe(query)
  yield* outdate(tx)
})

interface Changes {
  /** The last thing said about each item: how it is written now, or that it is gone. */
  readonly items: HashMap.HashMap<string, O.Option<ItemRow>>
  /** The last thing said about the marker. The outer none: nothing was. */
  readonly marker: O.Option<O.Option<MarkerRow>>
  readonly refetch: boolean
}
const unchanged: Changes = { items: HashMap.empty(), marker: O.none(), refetch: false }

const said = (input: {
  readonly seen: Changes
  readonly value: { readonly kind: FeedKind; readonly item: string }
  readonly row: O.Option<FeedRow>
}): Changes => {
  const { seen, value, row } = input
  return FeedKind.is.Coverage(value.kind)
    ? { ...seen, marker: row.pipe(O.filter(FeedRow.guards.Coverage), O.some) }
    : { ...seen, items: HashMap.set(seen.items, value.item, row.pipe(O.filter(FeedRow.guards.Item))) }
}

const changesOf = A.reduce(unchanged, (seen: Changes, message: ShapeMessage): Changes =>
  ShapeMessage.match(message, {
    Written: ({ value }) => said({ seen, value, row: O.some(value) }),
    Removed: ({ value }) => said({ seen, value, row: O.none() }),
    Control: ({ headers }) => (headers.control === "must-refetch" ? { ...unchanged, refetch: true } : seen)
  })
)

const organizationsOf = (input: { readonly changes: Changes; readonly held: O.Option<Checkpoint> }) =>
  A.dedupe([
    ...input.changes.items.pipe(
      HashMap.toValues,
      A.getSomes,
      A.map((row): string => row.body.organizationId)
    ),
    ...input.changes.marker.pipe(
      O.flatten,
      O.map((row): string => row.body.cut.organizationId),
      O.toArray
    ),
    ...input.held.pipe(
      O.flatMap((row) => row.organizationId),
      O.toArray
    )
  ])

const store = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly items: Changes["items"]
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, items } = input
  for (const keys of items.pipe(HashMap.keys, A.fromIterable, A.chunksOf(rowsAtOnce)))
    yield* tx.delete(comparisonReplica).where(inArray(comparisonReplica.item, keys)).pipe(query)
  const rows = yield* Effect.forEach(
    items.pipe(HashMap.toValues, A.getSomes),
    Effect.fnUntraced(function* ({ item, generation, body }): Effect.fn.Return<Stored, S.SchemaError> {
      const text = yield* ItemFields.FromJson.encodeEffect(ItemFields.make(body.fields))
      return { item, sku: body.fields.sku, generation, body: text }
    }),
    { concurrency: 1 }
  )
  for (const part of A.chunksOf(rows, rowsAtOnce)) yield* tx.insert(comparisonReplica).values(part).pipe(query)
})

const keep = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly batch: Batch
  readonly held: O.Option<Checkpoint>
  readonly organizationId: Checkpoint["organizationId"]
  readonly changes: Changes
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, batch, held, organizationId, changes } = input
  const marker = O.match(changes.marker, {
    onNone: () => O.flatMap(held, (row) => row.marker),
    onSome: O.map((row) => row.body)
  })
  const place = yield* Checkpoint.encodeEffect(
    Checkpoint.make({ handle: batch.handle, reached: batch.offset, organizationId, marker })
  )
  yield* tx
    .insert(comparisonCheckpoint)
    .values(place)
    .onConflictDoUpdate({ target: comparisonCheckpoint.single, set: place })
    .pipe(query)
  if (O.isSome(changes.marker) || !HashMap.isEmpty(changes.items)) yield* outdate(tx)
})

const applyBatch = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly batch: Batch
  readonly guard: Guard
}): Effect.fn.Return<boolean, DatabaseFailure | S.SchemaError> {
  const { tx, batch, guard } = input
  const changes = changesOf(batch.messages)
  const stored = yield* checkpointOf(tx)
  const held = changes.refetch ? O.none<Checkpoint>() : stored
  const organizations = organizationsOf({ changes, held })
  if (O.exists(held, (row) => row.handle !== batch.handle) || organizations.length > 1) return false
  // Rows without a place belong to a reading that is over.
  if (O.isNone(held)) yield* forget(tx)
  yield* store({ tx, items: changes.items })
  yield* guard
  // The stream has already gone back to its start here, so there is no place to keep.
  if (batch.offset === "-1") return true
  yield* keep({ tx, batch, held, organizationId: A.head(organizations), changes })
  return true
})

const verifiedOf = Effect.fnUntraced(function* (
  row: typeof comparisonCoverage.$inferSelect
): Effect.fn.Return<Coverage, S.SchemaError> {
  const marker = yield* MarkerText.decodeEffect(row.marker)
  const verifiedAt = yield* VerifiedAt.decodeEffect(row.verifiedAt)
  return row.current
    ? Coverage.cases.Verified.make({ marker, verifiedAt })
    : Coverage.cases.Behind.make({ marker, verifiedAt })
})

// What an older release verified and this one cannot read counts as never verified.
const coverageOf = Effect.fnUntraced(function* (tx: Builders): Effect.fn.Return<Coverage, DatabaseFailure> {
  const rows = yield* tx.select().from(comparisonCoverage).pipe(query)
  const found = yield* A.head(rows).pipe(O.map(verifiedOf), Effect.transposeOption, Effect.option)
  const readable = O.flatten(found)
  return O.isSome(readable) ? readable.value : Coverage.cases.Never.make({})
})

interface Look {
  readonly marker: CoverageMarker
  /** The rows still to be compared. None: they have not changed since they were found equal to the marker. */
  readonly rows: O.Option<ReadonlyArray<typeof comparisonReplica.$inferSelect>>
}

const look = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly head: ScopeHead
}): Effect.fn.Return<Look | Settled, DatabaseFailure> {
  const { tx, head } = input
  const checkpoint = yield* checkpointOf(tx)
  const organization = O.flatMap(checkpoint, (row) => row.organizationId)
  if (O.exists(organization, (id) => id !== head.organizationId)) return "Broken"
  const marker = O.flatMap(checkpoint, (row) => row.marker)
  // Until the marker stands where the inventory's log stands, a difference proves nothing: a change is on its way.
  if (O.isNone(marker) || marker.value.cut.source !== head.source || marker.value.cut.position !== head.position) {
    yield* outdate(tx)
    return "Behind"
  }
  const coverage = yield* coverageOf(tx)
  if (Coverage.guards.Verified(coverage)) return { marker: marker.value, rows: O.none() }
  const rows = yield* tx.select().from(comparisonReplica).pipe(query)
  return { marker: marker.value, rows: O.some(rows) }
})

const complete = Effect.fnUntraced(function* ({
  marker,
  rows
}: Look): Effect.fn.Return<boolean, S.SchemaError, Digest.Digest> {
  if (O.isNone(rows)) return true
  const { generation, cut } = marker
  if (rows.value.length !== cut.count || !A.every(rows.value, (row) => row.generation === generation)) return false
  const items = O.all(A.map(rows.value, (row) => ItemFields.FromJson.decodeOption(row.body)))
  if (O.isNone(items)) return false
  const digest = yield* comparisonDigest({ organizationId: cut.organizationId, items: items.value })
  return digest === cut.digest
})

const publish = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly look: Look
  readonly at: DateTime.Utc
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, at } = input
  if (O.isSome(input.look.rows)) {
    const { sku, body } = comparisonReplica
    const same = tx
      .select({ sku })
      .from(comparisonReplica)
      .where(and(eq(sku, comparisonRow.sku), eq(body, comparisonRow.body)))
    yield* tx.delete(comparisonRow).where(notExists(same)).pipe(query)
    yield* tx
      .insert(comparisonRow)
      .select(tx.select({ sku, body }).from(comparisonReplica))
      .onConflictDoNothing()
      .pipe(query)
  }
  const marker = yield* MarkerText.encodeEffect(input.look.marker)
  const verifiedAt = yield* VerifiedAt.encodeEffect(at)
  const found = { marker, verifiedAt, current: true }
  yield* tx
    .insert(comparisonCoverage)
    .values(found)
    .onConflictDoUpdate({ target: comparisonCoverage.single, set: found })
    .pipe(query)
})

const lookUp = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly skus: ReadonlyArray<string>
}): Effect.fn.Return<Compared, DatabaseFailure | S.SchemaError> {
  const { tx, skus } = input
  const coverage = yield* coverageOf(tx)
  const rows =
    A.isReadonlyArrayEmpty(skus) || Coverage.guards.Never(coverage)
      ? []
      : yield* tx
          .select()
          .from(comparisonRow)
          .where(inArray(comparisonRow.sku, [...skus]))
          .pipe(query)
  const items = yield* Effect.forEach(rows, (row) => ItemFields.FromJson.decodeEffect(row.body), { concurrency: 1 })
  return { coverage, items }
})

/**
 * The copy in the worker's own database. Only the lock holder's feed writes it, one answer at a time.
 *
 * @category services
 */
export class InventoryReplica extends Context.Service<InventoryReplica, InventoryReplicaShape>()(
  $I.id("InventoryReplica")
) {
  static readonly layer = Layer.effect(
    InventoryReplica,
    Effect.gen(function* () {
      const db = yield* Database
      const crypto = yield* Digest.Digest
      const guarded = <T, E>(input: { readonly guard: Guard; readonly run: (tx: Builders) => Effect.Effect<T, E> }) =>
        db.transaction((tx) => input.guard.pipe(Effect.andThen(input.run(tx)), Effect.tap(input.guard)))
      const resume: InventoryReplicaShape["resume"] = Effect.fn("InventoryReplica.resume")(
        function* (guard): Effect.fn.Return<O.Option<Place>, DatabaseFailure> {
          const held = yield* guarded({ guard, run: checkpointOf })
          return O.map(held, ({ handle, reached }) => ({ handle, offset: reached }))
        }
      )
      const apply: InventoryReplicaShape["apply"] = Effect.fn("InventoryReplica.apply")(function* ({
        batch,
        guard
      }): Effect.fn.Return<boolean, DatabaseFailure> {
        return yield* guarded({ guard, run: (tx) => applyBatch({ tx, batch, guard }) }).pipe(Effect.tap(shortenLog(db)))
      })
      const settle: InventoryReplicaShape["settle"] = Effect.fn("InventoryReplica.settle")(function* ({
        head,
        at,
        guard
      }): Effect.fn.Return<Settled, DatabaseFailure> {
        const seen = yield* guarded({ guard, run: (tx) => look({ tx, head }) })
        if (P.isString(seen)) return seen
        // The items are hashed outside a transaction, so an edit never waits for them.
        const whole = yield* complete(seen).pipe(Effect.provideService(Digest.Digest, crypto), query)
        if (!whole) return "Broken"
        yield* guarded({ guard, run: (tx) => publish({ tx, look: seen, at }) })
        yield* shortenLog(db)
        return "Verified"
      })
      const discard: InventoryReplicaShape["discard"] = Effect.fn("InventoryReplica.discard")(
        function* (guard): Effect.fn.Return<void, DatabaseFailure> {
          yield* guarded({ guard, run: forget })
        }
      )
      const compare: InventoryReplicaShape["compare"] = Effect.fn("InventoryReplica.compare")(function* ({
        skus,
        guard
      }): Effect.fn.Return<Compared, DatabaseFailure> {
        return yield* guarded({ guard, run: (tx) => lookUp({ tx, skus }) })
      })
      return InventoryReplica.of({ resume, apply, settle, discard, compare })
    })
  )
}
