/**
 * Reads the versions of imported items that a take-back can still remove or restore. These versions come
 * from the ItemRows projection's `itemRow` and `itemRowCopy` tables, which the item instances use to decide
 * whether to accept each command. Each query scopes its rows to the organization first.
 *
 * **Details**
 *
 * decision: 2026-11-29-move-3-which-tables-item-rows-writes
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, asc, eq, gt, sql } from "drizzle-orm"

import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import type { HeldItemsShape } from "@inventory/catalog-domain/Item/HeldItems.port"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import type { HeldCreate } from "@inventory/catalog-domain/Item/values/HeldCreate.value"
import type { HeldReplace } from "@inventory/catalog-domain/Item/values/HeldReplace.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"

import { itemRow } from "./ItemRow.table.ts"
import { itemRowCopy } from "./ItemRowCopy.table.ts"
import { heldItemRows } from "./internal/heldItemRows.ts"
import { $I } from "./internal/identity.ts"
import { storageRefused } from "./internal/storage.ts"

const heldKey = { organizationId: ItemRow.fields.organizationId, importId: ItemRow.fields.importId }
const take = S.Int.check(S.isGreaterThan(0)).annotateKey({ description: "How many records the page holds at most" })

class ReplacedAsked extends S.Opaque<ReplacedAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    ...heldKey,
    before: S.Option(
      S.Struct({ item: ReplacedCopy.fields.item, replacedBy: ReplacedCopy.fields.replacedBy })
    ).annotateKey({ description: "The replace the page before ended on; none for the first page" }),
    take
  }).pipe($I.annotate("ReplacedAsked", { description: "One page of an import's replaces, latest first" }))
) {}

class CreatedAsked extends S.Opaque<CreatedAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    ...heldKey,
    after: S.Option(ItemRow.fields.item).annotateKey({
      description: "The item the page before ended on; none for the first page"
    }),
    take
  }).pipe($I.annotate("CreatedAsked", { description: "One page of the items an import created, by item" }))
) {}

class PutAsideAsked extends S.Opaque<PutAsideAsked, { readonly brand: unique symbol }>()(
  S.Struct({ ...heldKey, item: ReplacedCopy.fields.item, replacedBy: ReplacedCopy.fields.replacedBy }).pipe(
    $I.annotate("PutAsideAsked", { description: "One replace of an import, whose record put aside is read" })
  )
) {}

class PutAside extends S.Opaque<PutAside, { readonly brand: unique symbol }>()(
  S.Struct({ fields: ReplacedCopy.fields.fields }).pipe(
    $I.annotate("PutAside", { description: "The record a replace put aside" })
  )
) {}

/**
 * `HeldItems` over the D1 binding.
 *
 * **Details**
 *
 * `created` is every `itemRow` the import's confirms created that is still stored, whoever changed it since, by item;
 * `replaced` every `itemRowCopy` of the import with `restored = 0`, the latest written first (`rowid`). A copy whose
 * item is no longer stored is still read, and its restore answers `Kept`.
 *
 * **Gotchas**
 *
 * It reads what `ItemRows` last wrote, so the walk waits for that projection where it must (`ItemRows.caughtUp`). A
 * page of `replaced` finds its place by the copy it names, whose `rowid` is looked up again for each page: the number
 * itself may change when the database is rebuilt, so it is never handed out.
 *
 * @category layers
 */
export const HeldItemsD1: Layer.Layer<HeldItems, never, D1Client.D1Client> = Layer.effect(
  HeldItems,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    const findCreated = SqlSchema.findAll({
      Request: S.toType(CreatedAsked),
      Result: heldItemRows.created,
      execute: ({ organizationId, importId, after, take }) =>
        query((db) =>
          db
            .select({
              item: itemRow.item,
              confirm: itemRow.confirm,
              sourceRow: itemRow.sourceRow,
              sourcePart: itemRow.sourcePart
            })
            .from(itemRow)
            .where(
              and(
                eq(itemRow.organizationId, organizationId),
                eq(itemRow.importId, importId),
                ...after.pipe(
                  O.toArray,
                  A.map((item) => gt(itemRow.item, item))
                )
              )
            )
            .orderBy(asc(itemRow.item))
            .limit(take)
        )
    })

    const findReplaced = SqlSchema.findAll({
      Request: S.toType(ReplacedAsked),
      Result: heldItemRows.copy,
      execute: ({ organizationId, importId, before, take }) =>
        query((db) =>
          db
            .select({
              item: itemRowCopy.item,
              confirm: itemRowCopy.confirm,
              version: itemRowCopy.version,
              replacedBy: itemRowCopy.replacedBy
            })
            .from(itemRowCopy)
            .where(
              and(
                eq(itemRowCopy.organizationId, organizationId),
                eq(itemRowCopy.importId, importId),
                eq(itemRowCopy.restored, 0),
                // The order the copies were written in is SQLite's rowid, which no column declares.
                ...before.pipe(
                  O.toArray,
                  A.map(
                    ({ item, replacedBy }) =>
                      sql`rowid < (SELECT min(rowid) FROM "itemRowCopy" WHERE "organizationId" = ${organizationId} AND "item" = ${item} AND "importId" = ${importId} AND "replacedBy" = ${replacedBy})`
                  )
                )
              )
            )
            .orderBy(sql`rowid DESC`)
            .limit(take)
        )
    })

    const findPutAside = SqlSchema.findOneOption({
      Request: PutAsideAsked,
      Result: PutAside,
      execute: ({ organizationId, importId, item, replacedBy }) =>
        query((db) =>
          db
            .select({ fields: itemRowCopy.fields })
            .from(itemRowCopy)
            .where(
              and(
                eq(itemRowCopy.organizationId, organizationId),
                eq(itemRowCopy.item, item),
                eq(itemRowCopy.importId, importId),
                eq(itemRowCopy.replacedBy, replacedBy)
              )
            )
            .limit(1)
        )
    })

    const replaced: HeldItemsShape["replaced"] = Effect.fn("HeldItems.replaced")(
      (
        page: Parameters<HeldItemsShape["replaced"]>[0]
      ): Effect.Effect<ReadonlyArray<HeldReplace>, S.SchemaError | D1Error> => findReplaced(ReplacedAsked.make(page)),
      storageRefused({ step: "HeldItems.replaced", during: "Read" })
    )
    const created: HeldItemsShape["created"] = Effect.fn("HeldItems.created")(
      (
        page: Parameters<HeldItemsShape["created"]>[0]
      ): Effect.Effect<ReadonlyArray<HeldCreate>, S.SchemaError | D1Error> => findCreated(CreatedAsked.make(page)),
      storageRefused({ step: "HeldItems.created", during: "Read" })
    )
    const putAside: HeldItemsShape["putAside"] = Effect.fn("HeldItems.putAside")(
      (replace: Parameters<HeldItemsShape["putAside"]>[0]): Effect.Effect<O.Option<string>, S.SchemaError | D1Error> =>
        findPutAside(PutAsideAsked.make(replace)).pipe(Effect.map(O.map(({ fields }) => fields))),
      storageRefused({ step: "HeldItems.putAside", during: "Read" })
    )

    return HeldItems.of({ replaced, created, putAside })
  })
).pipe(Layer.provide(Drizzle.layer))
