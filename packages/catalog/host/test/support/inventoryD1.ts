/**
 * The change log on D1 and the inventory behind it, for the shared tests of the copy. Items are written by the store
 * the app writes them with, on the migrated database, so the log a test reads is what the triggers recorded.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { D1, D1Binding } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Test } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { InventoryMemoryShape } from "@inventory/catalog-domain/Comparison/ChangeLog.memory"
import { InventoryMemory } from "@inventory/catalog-domain/Comparison/ChangeLog.memory"
import { ComparisonCopyMemory } from "@inventory/catalog-domain/Comparison/ComparisonCopy.memory"
import { ReconciliationMemory } from "@inventory/catalog-domain/Comparison/Reconciliation.memory"
import { ShapeScopeMemory } from "@inventory/catalog-domain/Comparison/ShapeScope.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { itemInstanceOf } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"
import { catalogDeparture } from "@inventory/catalog-host/CatalogDeparture"
import { ChangeLogD1 } from "@inventory/catalog-host/ChangeLogD1"
import { WritePlace } from "@inventory/kernel/EventPlace"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { northline } from "./comparisonBench.ts"
import { stores } from "./database.ts"

const at = DateTime.makeUnsafe("2026-12-15T00:00:00Z")
const importId = ImportId.make("00000000-0000-4000-8000-000000000301")

/** What a write of a test says: whose item, its record, and a place no other write of the database has. */
export interface WriteOf {
  readonly organizationId: OrganizationId
  readonly fields: ItemFields
  /** The write's own number, from which its place and version are made. */
  readonly nth: number
  readonly aisle: string
}

const written = Effect.fnUntraced(function* (of: WriteOf): Effect.fn.Return<
  {
    readonly item: string
    readonly place: WritePlace
    readonly fields: string
    readonly version: string
    readonly aisle: string
    readonly by: string
  },
  S.SchemaError
> {
  const { organizationId, fields, nth, aisle } = of
  const text = yield* ItemFields.FromJson.encodeEffect(fields)
  return {
    item: itemInstanceOf({ organizationId, sku: fields.sku }),
    place: WritePlace.make({ stream: `test/${nth}`, seq: 1 }),
    fields: text,
    version: `v${nth}`,
    aisle,
    by: organizationId === northline ? "mem_tom" : "mem_marcus"
  }
})

/** The write of an item an import creates. */
export const createdBy = Effect.fnUntraced(function* (of: WriteOf): Effect.fn.Return<ItemRowWrite, S.SchemaError> {
  const { item, place, fields, version, aisle, by } = yield* written(of)
  const row = ItemRow.make({
    item,
    organizationId: of.organizationId,
    createdBy: by,
    importId,
    confirm: "confirm_log",
    row: 2,
    part: 0,
    fields,
    version,
    aisle
  })
  return ItemRowWrite.cases.Created.make({ place, at, row })
})

/** The write of a person's edit. */
export const editedBy = Effect.fnUntraced(function* (of: WriteOf): Effect.fn.Return<ItemRowWrite, S.SchemaError> {
  const { item, place, fields, version, aisle, by } = yield* written(of)
  return ItemRowWrite.cases.Edited.make({ place, item, fields, aisle, version, by, at, audit: O.none() })
})

/** An import's replace of the item's record `was` by `fields`, and the take-back of that import, as writes `nth` and `nth + 1`. */
export const swappedBy = Effect.fnUntraced(function* (
  of: WriteOf & { readonly was: ItemFields }
): Effect.fn.Return<ReadonlyArray<ItemRowWrite>, S.SchemaError> {
  const { item, place, fields, version, by } = yield* written(of)
  const was = yield* written({ ...of, fields: of.was, nth: Num.increment(of.nth) })
  const copy = ReplacedCopy.make({
    item,
    importId,
    confirm: "confirm_replace",
    by,
    fields: was.fields,
    version: "v_before",
    replacedBy: version,
    restored: false
  })
  return [
    ItemRowWrite.cases.Replaced.make({ place, fields, version, copy, at }),
    ItemRowWrite.cases.Restored.make({ place: was.place, item, importId, fields: was.fields, version: "v_before" })
  ]
})

/** The write that removes the item. */
export const removedBy = (of: {
  readonly organizationId: OrganizationId
  readonly sku: string
  readonly nth: number
}): ItemRowWrite =>
  ItemRowWrite.cases.Removed.make({
    place: WritePlace.make({ stream: `test/${of.nth}`, seq: 1 }),
    item: itemInstanceOf(of)
  })

const organizations = new URL("../../../../../apps/inventory/seeds/organizations.sql", import.meta.url)

const inventoryD1: Layer.Layer<
  InventoryMemory,
  D1Error,
  ItemRowStore | D1 | D1Binding | Drizzle | SqlClient.SqlClient
> = Layer.effect(
  InventoryMemory,
  Effect.gen(function* () {
    const store = yield* ItemRowStore
    const d1 = yield* D1
    const db = yield* D1Binding
    const sql = yield* SqlClient.SqlClient
    const departure = yield* catalogDeparture
    const counter = yield* Ref.make(0)
    const next = Ref.updateAndGet(counter, Num.increment)

    const isStored = Effect.fnUntraced(function* (item: string): Effect.fn.Return<boolean, SqlError.SqlError> {
      const rows = yield* sql`SELECT 1 FROM itemRow WHERE item = ${item}`
      return A.isReadonlyArrayNonEmpty(rows)
    })

    const put: InventoryMemoryShape["put"] = Effect.fnUntraced(function* ({
      organizationId,
      fields
    }): Effect.fn.Return<void, SqlError.SqlError | S.SchemaError | StorageUnavailable> {
      const nth = yield* next
      const stored = yield* isStored(itemInstanceOf({ organizationId, sku: fields.sku }))
      const write = yield* (stored ? editedBy : createdBy)({ organizationId, fields, nth, aisle: "" })
      yield* store.write([write], organizationId)
    }, Effect.orDie)

    const remove: InventoryMemoryShape["remove"] = Effect.fnUntraced(function* ({
      organizationId,
      sku
    }): Effect.fn.Return<void, StorageUnavailable> {
      const nth = yield* next
      yield* store.write([removedBy({ organizationId, sku, nth })], organizationId)
    }, Effect.orDie)

    const spoil: InventoryMemoryShape["spoil"] = Effect.fnUntraced(function* (
      organizationId
    ): Effect.fn.Return<void, SqlError.SqlError> {
      yield* sql`INSERT INTO changeLogEntry (organizationId, previousPosition, kind, fields, sku)
        SELECT organizationId, position, 'Upsert', '{}', NULL FROM changeLogHead WHERE organizationId = ${organizationId}`
      yield* sql`UPDATE changeLogHead SET position =
        (SELECT max(position) FROM changeLogEntry WHERE organizationId = ${organizationId})
        WHERE organizationId = ${organizationId}`
    }, Effect.orDie)

    const lose: InventoryMemoryShape["lose"] = Effect.fnUntraced(function* (
      organizationId
    ): Effect.fn.Return<void, SqlError.SqlError> {
      yield* sql`DELETE FROM changeLogEntry WHERE position =
        (SELECT min(position) FROM changeLogEntry WHERE organizationId = ${organizationId})`
    }, Effect.orDie)

    const depart: InventoryMemoryShape["depart"] = Effect.fnUntraced(function* (
      organizationId
    ): Effect.fn.Return<void, SqlError.SqlError | D1Error> {
      yield* d1.batch(A.map(departure, (statement) => statement(organizationId)))
      yield* sql`DELETE FROM member WHERE organizationId = ${organizationId}`
      yield* sql`DELETE FROM organization WHERE id = ${organizationId}`
    }, Effect.orDie)

    // A database made new: positions begin at 1 again, which only its own `sqlite_sequence` row holds back.
    const startAgain: InventoryMemoryShape["startAgain"] = Effect.gen(function* () {
      yield* sql`DELETE FROM itemRow`
      yield* sql`DELETE FROM changeLogEntry`
      yield* sql`DELETE FROM changeLogHead`
      yield* sql`DELETE FROM sqlite_sequence WHERE name = 'changeLogEntry'`
      yield* Layer.build(D1Test.seed(organizations)).pipe(Effect.provideService(D1Binding, db))
    }).pipe(Effect.scoped, Effect.orDie)

    return InventoryMemory.of({ put, remove, spoil, lose, depart, startAgain })
  })
)

/** The inventory and its change log on a migrated D1, without a copy. */
export const changeLogOnD1 = Layer.merge(ChangeLogD1, inventoryD1).pipe(
  Layer.provideMerge(Layer.merge(stores, Digest.layerWebCrypto)),
  Layer.orDie
)

/** The copy, its check and the scope, all in memory, over whichever change log they are given. */
export const copyAndRest = Layer.merge(ReconciliationMemory, ShapeScopeMemory).pipe(
  Layer.provideMerge(ComparisonCopyMemory)
)

/** The feed whose inventory and change log are on a migrated D1. The copy and the rest are the in-memory twins. */
export const feedD1 = copyAndRest.pipe(Layer.provideMerge(changeLogOnD1))
