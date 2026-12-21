/**
 * `ItemPages` on D1: the Items page's questions asked of the rows the catalog's model writes (`itemRow`, which
 * `ItemRows` keeps), through the same SQL as today's `item` table (`itemPageReads`). Each column the table
 * may filter or sort by is read out of the row's record with SQLite's JSON functions, the search reads the
 * `itemRowSearch` index the table's triggers keep, and the creator is named from the member record. The one rule not
 * to break: every read says the organization, outside any filter's group.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { sql } from "drizzle-orm"

import type { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { member } from "@inventory/access-host/Member.table"
import { ItemPageRow, ModelItemPage, Version } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { itemIdOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import type { ItemPagesShape } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { itemRow } from "./ItemRow.table.ts"
import { $I } from "./internal/identity.ts"
import type { ItemSource } from "./internal/itemPageReads.ts"
import { itemPageReads } from "./internal/itemPageReads.ts"
import { itemReadFields } from "./internal/itemRow.ts"
import { storageRefused } from "./internal/storage.ts"

// One key of the row's record, as SQLite's JSON functions read it: a text, a number, JSON `null` as NULL, a list or an
// object as its JSON text, and `true` and `false` as 1 and 0. The path is written here, never bound.
const recorded = (path: string): SQL => sql`json_extract(${itemRow.fields}, ${sql.raw(`'$.${path}'`)})`

const sku = recorded("sku")
const name = recorded("name")
const description = recorded("description")
// An item is active while its stocking says so; inactive and discontinued items are not.
const isActive = sql`(${recorded("stocking.kind")} = 'Active')`

/** The stored item as a row of `itemRow` answers it, the instance in place of the id. */
class ItemRowItem extends S.Opaque<ItemRowItem, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Struct.omit(itemReadFields, ["id"]),
    version: Version.annotateKey({ description: "The version read with these values" }),
    item: ItemInstance.pipe(S.annotateKey({ description: "The item's instance, which its id is worked out from" }))
  }).pipe($I.annotate("ItemRowItem", { description: "A stored item as a row of itemRow answers it" }))
) {}

const StoredItemFromItemRow = ItemRowItem.pipe(
  S.decodeTo(S.toType(ItemPageRow), {
    decode: SchemaGetter.transform(({ item, isActive, discontinuedOn, ...rest }) =>
      ItemPageRow.make({ ...rest, id: itemIdOf(item), stocking: stockingOf({ isActive, discontinuedOn }) })
    ),
    encode: SchemaGetter.forbidden(
      () => "An item row is written by the ItemRows projection, never back into a read row"
    )
  }),
  $I.annotate("StoredItemFromItemRow", { description: "A row of itemRow read as the item it holds" })
)

// What a row answers, each under the name `ItemRowItem` reads it by.
const itemRowSelection = {
  item: itemRow.item,
  sku: sku.as("sku"),
  name: name.as("name"),
  description: description.as("description"),
  category: recorded("category").as("category"),
  uom: recorded("uom").as("uom"),
  unitCost: recorded("unitCost").as("unitCost"),
  quantityOnHand: recorded("quantityOnHand").as("quantityOnHand"),
  reorderPoint: recorded("reorderPoint").as("reorderPoint"),
  isActive: isActive.as("isActive"),
  discontinuedOn: recorded("stocking.on").as("discontinuedOn"),
  lotTracked: recorded("lotTracked").as("lotTracked"),
  tags: recorded("tags").as("tags"),
  firstReceivedOn: recorded("firstReceivedOn").as("firstReceivedOn"),
  dimensions: recorded("dimensions").as("dimensions"),
  vendors: recorded("vendors").as("vendors"),
  aisleLabel: sql`NULLIF(${itemRow.aisle}, '')`.as("aisleLabel"),
  createdAt: itemRow.createdAt,
  // The creator by the name the member record holds now; a removed member keeps their record and their name.
  createdBy: sql`COALESCE((SELECT ${member.name} FROM ${member}
    WHERE ${member.organizationId} = ${itemRow.organizationId} AND ${member.id} = ${itemRow.createdBy}),
    ${itemRow.createdBy})`.as("createdBy"),
  version: itemRow.version,
  revision: itemRow.revision
}

const itemRowSource: ItemSource = {
  table: itemRow,
  organizationId: itemRow.organizationId,
  columns: {
    name,
    sku,
    description,
    category: recorded("category"),
    uom: recorded("uom"),
    isActive,
    lotTracked: recorded("lotTracked"),
    quantityOnHand: recorded("quantityOnHand"),
    unitCost: recorded("unitCost"),
    reorderPoint: recorded("reorderPoint"),
    firstReceivedOn: recorded("firstReceivedOn"),
    createdAt: itemRow.createdAt
  },
  key: itemRow.item,
  searchKey: sql`${itemRow}.rowid`,
  search: sql.raw("itemRowSearch"),
  selection: itemRowSelection,
  row: StoredItemFromItemRow
}

class BySkuAsked extends S.Opaque<BySkuAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    after: S.OptionFromNullOr(S.String),
    take: S.Int
  }).pipe($I.annotate("BySkuAsked", { description: "Whose items, after which SKU, and how many" }))
) {}

/**
 * `ItemPages` on D1: the page and the facets through the SQL every source of items shares, and every item by SKU a
 * page at a time.
 *
 * @category layers
 */
export const ItemPagesD1: Layer.Layer<ItemPages, never, D1Client.D1Client | D1> = Layer.effect(
  ItemPages,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const reads = yield* itemPageReads(itemRowSource)

    // In SKU order, ignoring case as the page's SKU order does: the index's own order, so it is a walk, not a sort.
    const findBySku = SqlSchema.findAll({
      Request: BySkuAsked,
      Result: StoredItemFromItemRow,
      execute: ({ organizationId, after, take }) =>
        query((db) =>
          db
            .select(itemRowSelection)
            .from(itemRow)
            .where(
              sql`${itemRow.organizationId} = ${organizationId} AND (${after} IS NULL OR ${sku} COLLATE NOCASE > ${after})`
            )
            .orderBy(sql`${sku} COLLATE NOCASE`, itemRow.item)
            .limit(take)
        )
    })

    const bySku: ItemPagesShape["bySku"] = Effect.fn("ItemPages.bySku")(
      function* (asked): Effect.fn.Return<ReadonlyArray<StoredItem>, S.SchemaError | D1Error> {
        return yield* findBySku(BySkuAsked.make(asked))
      },
      storageRefused({ step: "ItemPages.bySku", during: "Read" })
    )

    const page: ItemPagesShape["page"] = Effect.fn("ItemPages.page")(function* ({
      organizationId,
      query: asked
    }): Effect.fn.Return<ModelItemPage, StorageUnavailable> {
      const result = yield* reads.page({ query: asked, organizationId })
      if (ModelItemPage.is(result)) return result
      return yield* Effect.die(Invariant.make({ message: "ItemPages read an item without its version" }))
    })
    const facets: ItemPagesShape["facets"] = reads.facets

    return ItemPages.of({ page, facets, bySku })
  })
).pipe(Layer.provide(Drizzle.layer))
