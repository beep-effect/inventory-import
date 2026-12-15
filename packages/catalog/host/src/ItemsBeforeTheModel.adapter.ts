/**
 * `ItemsBeforeTheModel` on D1: the `item` rows whose SKU has no row of `ItemRows` in their organization, of an import
 * the model has no record of, read with the confirm that stored each. An item's instance in the model is its
 * organization's id and its SKU's key with a `/` between, which is the `item` column of `itemRow`, so one `NOT EXISTS`
 * on that table's key finds them. The one thing not to break: an item of an import the model holds is never read, since
 * that import's confirm creates it in the model itself (`CreateItems`), and a seed run while it is being written would
 * take its create's place and count it as already there.
 *
 * **Details**
 *
 * `seededGone` reads the other way: the `itemRow` rows of an import the model has no record of (the seed's copies)
 * whose SKU no `item` row of their organization holds, so the seed removes them from the model. An item of an import
 * the model holds is never read here either.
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

import type { SQL } from "drizzle-orm"
import { sql } from "drizzle-orm"

import type { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ItemsBeforeTheModelShape } from "@inventory/catalog-domain/Item/ItemsBeforeTheModel.port"
import { ItemsBeforeTheModel } from "@inventory/catalog-domain/Item/ItemsBeforeTheModel.port"
import { ItemBeforeTheModel } from "@inventory/catalog-domain/Item/values/ItemBeforeTheModel.value"
import { OrganizationId } from "@inventory/kernel/Ids"

import { importDraftFact } from "./ImportDraftFact.table.ts"
import { item } from "./Item.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { createdColumns } from "./internal/createdColumns.ts"
import { heldItemRows } from "./internal/heldItemRows.ts"
import { $I } from "./internal/identity.ts"
import { itemReadFields } from "./internal/itemRow.ts"
import { itemSelection } from "./internal/itemSelection.ts"
import { storageRefused } from "./internal/storage.ts"

// True while `ItemRows` holds no row of the item's SKU in its organization, and the model has recorded nothing of the
// import that stored it: `DraftRows` writes a fact of every import the model holds, from its staging on.
const beforeTheModel: SQL = sql`NOT EXISTS (SELECT 1 FROM ${itemRow}
  WHERE ${itemRow.organizationId} = ${item.organizationId}
    AND ${itemRow.item} = ${item.organizationId} || '/' || ${item.skuKey})
  AND NOT EXISTS (SELECT 1 FROM ${importDraftFact}
  WHERE ${importDraftFact.organizationId} = ${item.organizationId}
    AND ${importDraftFact.importId} = ${item.importId})`

// True while no stored item of the row's organization holds its SKU, and the model has recorded nothing of the import
// whose confirm the row names: a copy the seed made of an item a take-back has since removed from the stored records.
const seededAndGone: SQL = sql`NOT EXISTS (SELECT 1 FROM ${item}
  WHERE ${item.organizationId} = ${itemRow.organizationId}
    AND ${itemRow.item} = ${item.organizationId} || '/' || ${item.skuKey})
  AND NOT EXISTS (SELECT 1 FROM ${importDraftFact}
  WHERE ${importDraftFact.organizationId} = ${itemRow.organizationId}
    AND ${importDraftFact.importId} = ${itemRow.importId})`

const { item: _item, ...source } = ItemBeforeTheModel.fields

class ItemBeforeTheModelRow extends S.Opaque<ItemBeforeTheModelRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...itemReadFields,
    importId: source.importId,
    batchId: source.confirm,
    sourceRow: source.row,
    sourcePart: source.part,
    createdById: source.createdById
  }).pipe(
    $I.annotate("ItemBeforeTheModelRow", {
      description: "An item row as SQLite stores it, with the confirm that stored it"
    })
  )
) {}

const ItemBeforeTheModelFromRow = ItemBeforeTheModelRow.pipe(
  S.decodeTo(S.toType(ItemBeforeTheModel), {
    decode: SchemaGetter.transform(
      ({ importId, batchId, sourceRow, sourcePart, createdById, isActive, discontinuedOn, ...row }) =>
        ItemBeforeTheModel.make({
          item: StoredItem.make({ ...row, stocking: stockingOf({ isActive, discontinuedOn }) }),
          importId,
          confirm: batchId,
          row: sourceRow,
          part: sourcePart,
          createdById
        })
    ),
    encode: SchemaGetter.forbidden(() => "An item is written by its import's confirm, never back into a read row")
  }),
  $I.annotate("ItemBeforeTheModelFromRow", { description: "An item row read as an item stored before the model" })
)

/**
 * `ItemsBeforeTheModel` on D1.
 *
 * @category layers
 */
export const ItemsBeforeTheModelD1: Layer.Layer<ItemsBeforeTheModel, never, D1Client.D1Client | D1> = Layer.effect(
  ItemsBeforeTheModel,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    const findOrganizations = SqlSchema.findAll({
      Request: S.Void,
      Result: S.Struct({ organizationId: S.String }),
      execute: () =>
        query((db) =>
          db
            .selectDistinct({ organizationId: item.organizationId })
            .from(item)
            .where(beforeTheModel)
            .orderBy(item.organizationId)
        )
    })
    const findItems = SqlSchema.findAll({
      Request: OrganizationId,
      Result: ItemBeforeTheModelFromRow,
      execute: (organizationId) =>
        query((db) =>
          db
            .select({
              ...itemSelection,
              importId: item.importId,
              batchId: item.batchId,
              sourceRow: item.sourceRow,
              sourcePart: item.sourcePart,
              createdById: item.createdById
            })
            .from(item)
            .where(sql`${item.organizationId} = ${organizationId} AND ${beforeTheModel}`)
            .orderBy(item.skuKey)
        )
    })

    const findGone = SqlSchema.findAll({
      Request: S.Void,
      Result: heldItemRows.created,
      execute: () =>
        query((db) =>
          db.select(createdColumns).from(itemRow).where(seededAndGone).orderBy(itemRow.organizationId, itemRow.item)
        )
    })

    const organizations: ItemsBeforeTheModelShape["organizations"] = findOrganizations(undefined).pipe(
      Effect.map(A.map((row) => row.organizationId)),
      storageRefused({ step: "ItemsBeforeTheModel.organizations", during: "Read" })
    )
    const ofOrganization: ItemsBeforeTheModelShape["ofOrganization"] = Effect.fn("ItemsBeforeTheModel.ofOrganization")(
      function* (organizationId): Effect.fn.Return<ReadonlyArray<ItemBeforeTheModel>, S.SchemaError | D1Error> {
        return yield* findItems(OrganizationId.make(organizationId))
      },
      storageRefused({ step: "ItemsBeforeTheModel.ofOrganization", during: "Read" })
    )

    const seededGone: ItemsBeforeTheModelShape["seededGone"] = findGone(undefined).pipe(
      storageRefused({ step: "ItemsBeforeTheModel.seededGone", during: "Read" })
    )

    return ItemsBeforeTheModel.of({ organizations, ofOrganization, seededGone })
  })
).pipe(Layer.provide(Drizzle.layer))
