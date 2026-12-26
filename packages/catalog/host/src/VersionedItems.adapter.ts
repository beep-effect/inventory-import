/**
 * `VersionedItems` on D1: the stored `item` rows of the SKU keys asked, each joined to the row `ItemRows` wrote of the
 * same item. An item's instance in the model is its organization's id and its SKU's key with a `/` between, which is
 * the `item` column of `itemRow`. The one thing not to break: the values and the version are read by one statement, so
 * an edit, which writes both tables in one batch, is never read in one of them alone.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, sql } from "drizzle-orm"

import type { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { VersionedItemsShape } from "@inventory/catalog-domain/Item/VersionedItems.port"
import { VersionedItems } from "@inventory/catalog-domain/Item/VersionedItems.port"
import { VersionedItem } from "@inventory/catalog-domain/Item/values/VersionedItem.value"
import { OrganizationId } from "@inventory/kernel/Ids"

import { item } from "./Item.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { $I } from "./internal/identity.ts"
import { itemReadFields } from "./internal/itemRow.ts"
import { itemSelection } from "./internal/itemSelection.ts"
import { jsonPieces, piece } from "./internal/pieces.ts"
import { storageRefused } from "./internal/storage.ts"

class VersionedAsked extends S.Opaque<VersionedAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the items are of" })),
    keys: piece(S.String).pipe(S.annotateKey({ description: "One piece of the SKU keys asked, as one bound value" }))
  }).pipe(
    $I.annotate("VersionedAsked", {
      description: "One organization and one piece of the SKU keys whose items are read"
    })
  )
) {}

class VersionedRow extends S.Opaque<VersionedRow, { readonly brand: unique symbol }>()(
  S.Struct({ ...itemReadFields, version: VersionedItem.fields.version }).pipe(
    $I.annotate("VersionedRow", { description: "An item row as SQLite stores it, with the version of the model's row" })
  )
) {}

const VersionedItemFromRow = VersionedRow.pipe(
  S.decodeTo(S.toType(VersionedItem), {
    decode: SchemaGetter.transform(({ version, isActive, discontinuedOn, ...row }) =>
      VersionedItem.make({
        stored: StoredItem.make({ ...row, stocking: stockingOf({ isActive, discontinuedOn }) }),
        version
      })
    ),
    encode: SchemaGetter.forbidden(() => "An item is written by its insert or edit, never back into a read row")
  }),
  $I.annotate("VersionedItemFromRow", { description: "An item row read as a stored item with its version" })
)

/** The most keys one read names: each piece is one bound value json_each reads, so D1's bound-parameter limit holds. */
const mostAsked = 5_000

/**
 * `VersionedItems` on D1.
 *
 * @category layers
 */
export const VersionedItemsD1: Layer.Layer<VersionedItems, never, D1Client.D1Client | D1> = Layer.effect(
  VersionedItems,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    const findVersioned = SqlSchema.findAll({
      Request: VersionedAsked,
      Result: VersionedItemFromRow,
      execute: ({ organizationId, keys }) =>
        query((db) =>
          db
            .select({ ...itemSelection, version: itemRow.version })
            .from(item)
            .leftJoin(
              itemRow,
              and(
                eq(itemRow.organizationId, item.organizationId),
                sql`${itemRow.item} = ${item.organizationId} || '/' || ${item.skuKey}`
              )
            )
            .where(
              and(
                eq(item.organizationId, organizationId),
                sql`${item.skuKey} IN (SELECT value FROM json_each(${keys}))`
              )
            )
        )
    })

    const among: VersionedItemsShape["among"] = Effect.fn("VersionedItems.among")(
      function* ({ organizationId, keys }): Effect.fn.Return<ReadonlyArray<VersionedItem>, S.SchemaError | D1Error> {
        const pieces = yield* jsonPieces(A.dedupe(keys), { of: S.String, most: mostAsked })
        const found = yield* Effect.forEach(
          pieces,
          (asked) => findVersioned(VersionedAsked.make({ organizationId, keys: asked })),
          { concurrency: 1 }
        )
        return A.flatten(found)
      },
      storageRefused({ step: "VersionedItems.among", during: "Read" })
    )

    return VersionedItems.of({ among })
  })
).pipe(Layer.provide(Drizzle.layer))
