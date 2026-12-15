/**
 * The Items table on D1: one page of an organization's items and what the table's filters can offer, read from
 * today's `item` table through the SQL every source of items shares (`itemPageReads`), and the guarded
 * edit. The one rule not to break: an edit writes only while the item is at the revision it was made on and holds
 * something other than the edit says, and its audit line is written under the same condition.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, eq, exists, or, sql } from "drizzle-orm"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
import { EditOutcome } from "@inventory/catalog-domain/Item/values/EditOutcome.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import { item } from "./Item.table.ts"
import { actingOperatorName, activityColumns } from "./internal/auditLine.ts"
import { $I } from "./internal/identity.ts"
import type { ItemSource } from "./internal/itemPageReads.ts"
import { itemPageReads } from "./internal/itemPageReads.ts"
import { StoredItemFromRow } from "./internal/itemRow.ts"
import { itemSelection } from "./internal/itemSelection.ts"
import { stockingColumns, stockingToColumns } from "./internal/stockingColumns.ts"
import { storageRefused } from "./internal/storage.ts"

// Today's items: each column the table may filter or sort by is the stored column of that name, and the search index
// `itemSearch` holds each item's row under the item's rowid.
const itemSource: ItemSource = {
  table: item,
  organizationId: item.organizationId,
  columns: {
    name: item.name,
    sku: item.sku,
    description: item.description,
    category: item.category,
    uom: item.uom,
    isActive: item.isActive,
    lotTracked: item.lotTracked,
    quantityOnHand: item.quantityOnHand,
    unitCost: item.unitCost,
    reorderPoint: item.reorderPoint,
    firstReceivedOn: item.firstReceivedOn,
    createdAt: item.createdAt
  },
  key: item.id,
  searchKey: sql`${item}.rowid`,
  search: sql.raw("itemSearch"),
  selection: itemSelection,
  row: StoredItemFromRow
}

const {
  revision: editRevision,
  sku: editSku,
  stocking: _stocking,
  lotTracked: _lotTracked,
  ...editFields
} = ItemEdit.fields
class EditColumns extends S.Opaque<EditColumns, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: editRevision,
    // The item the edit names, never written: an edit does not change an item's SKU.
    sku: editSku,
    columns: S.Struct({
      ...editFields,
      ...stockingColumns,
      lotTracked: S.BooleanFromBit
    })
  }).pipe($I.annotate("EditColumns", { description: "Editable item columns and the revision their write must match" }))
) {}

const itemEditProjection = EditColumns.pipe(
  S.decodeTo(
    S.toType(ItemEdit),
    SchemaTransformation.transform({
      decode: ({ revision, sku, columns: { isActive, discontinuedOn, ...columns } }) =>
        ItemEdit.make({ ...columns, revision, sku, stocking: stockingOf({ isActive, discontinuedOn }) }),
      encode: ({ revision, sku, stocking, ...columns }) =>
        EditColumns.make({
          revision,
          sku,
          columns: { ...columns, ...stockingToColumns(stocking) }
        })
    })
  )
)

// A request to edit one item, including who made the edit, when, and which revision it was based on.
/**
 * One edit of one item, by whom, with the revision it was made on
 *
 * @category models
 */
export class EditRequest extends S.Opaque<EditRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    org: OrganizationId,
    actor: MemberId,
    name: S.String,
    id: S.String,
    activity: S.String,
    at: D1Instant,
    operator: S.OptionFromNullOr(S.String),
    edit: itemEditProjection
  }).pipe(
    $I.annotate("EditRequest", { description: "One edit of one item, by whom, with the revision it was made on" })
  )
) {}

export declare namespace EditRequest {
  /**
   * The organization, actor and item revision bound when saving an edit.
   *
   * @category models
   */
  export interface Encoded {
    readonly org: OrganizationId.Encoded
    readonly actor: MemberId.Encoded
    readonly name: string
    readonly id: string
    readonly activity: string
    readonly at: D1Instant.Encoded
    readonly operator: string | null
    readonly edit: {
      readonly revision: ItemEdit.Encoded["revision"]
      readonly sku: ItemEdit.Encoded["sku"]
      readonly columns: {
        readonly name: ItemEdit.Encoded["name"]
        readonly description: ItemEdit.Encoded["description"]
        readonly category: ItemEdit.Encoded["category"]
        readonly uom: ItemEdit.Encoded["uom"]
        readonly unitCost: ItemEdit.Encoded["unitCost"]
        readonly quantityOnHand: ItemEdit.Encoded["quantityOnHand"]
        readonly reorderPoint: ItemEdit.Encoded["reorderPoint"]
        readonly firstReceivedOn: ItemEdit.Encoded["firstReceivedOn"]
        readonly aisleLabel: ItemEdit.Encoded["aisleLabel"]
        readonly shelfCode?: string | null
        readonly isActive: 0 | 1
        readonly lotTracked: 0 | 1
        readonly discontinuedOn: string | null
      }
    }
  }
}

/**
 * `ItemStore` on D1: the page, the facets and the guarded edit, built with Drizzle.
 *
 * @category layers
 */
export const ItemStoreD1 = Layer.effect(
  ItemStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const { batch } = yield* D1
    const random = yield* SecureRandom.SecureRandom
    const reads = yield* itemPageReads(itemSource)

    const findItem = SqlSchema.findOneOption({
      Request: S.Struct({ org: OrganizationId, id: S.String }),
      Result: StoredItemFromRow,
      execute: ({ org, id }) =>
        query((db) =>
          db
            .select(itemSelection)
            .from(item)
            .where(and(eq(item.organizationId, org), eq(item.id, id)))
        )
    })
    // True while the item is at the revision the edit was made on and holds something other than the edit says.
    const editable = ({ db, r }: { readonly db: DrizzleBuilders; readonly r: EditRequest.Encoded }): SQL =>
      exists(
        db
          .select({ one: sql`1` })
          .from(item)
          .where(
            and(
              eq(item.organizationId, r.org),
              eq(item.id, r.id),
              eq(item.revision, r.edit.revision),
              // Compare only supplied keys. A null clears the column. An omitted key keeps its value.
              or(
                ...A.map(Struct.keys(r.edit.columns), (column) => sql`${item[column]} IS NOT ${r.edit.columns[column]}`)
              )
            )
          )
      )
    // The audit line first, while the condition can still be true, then the change under the same condition.
    const editedLine = yield* Drizzle.statement({
      Request: EditRequest,
      Result: NoRows,
      build: ({ request: r, db }) =>
        db.insert(activity).select(
          db
            .select(
              activityColumns(r, {
                action: sql`'ItemEdited'`.as("action"),
                detail: sql`''`.as("detail"),
                fact: sql`json_object('_tag', 'ItemEdited', 'sku', ${item.sku}, 'name', ${r.edit.columns.name})`.as(
                  "fact"
                )
              })
            )
            .from(item)
            .where(and(eq(item.organizationId, r.org), eq(item.id, r.id), editable({ db, r })))
        )
    })
    const editItem = yield* Drizzle.statement({
      Request: EditRequest,
      Result: S.Array(StoredItemFromRow),
      build: ({ request: r, db }) =>
        db
          .update(item)
          .set({
            ...r.edit.columns,
            revision: sql`${item.revision} + 1`,
            updatedById: r.actor,
            updatedBy: r.name,
            updatedAt: r.at
          })
          .where(and(eq(item.organizationId, r.org), eq(item.id, r.id), editable({ db, r })))
          .returning(itemSelection)
    })
    const editHandler: {
      (options: { readonly actor: Member; readonly change: ItemEdit }): (self: string) => Effect.Effect<EditOutcome>
      (self: string, options: { readonly actor: Member; readonly change: ItemEdit }): Effect.Effect<EditOutcome>
    } = dual(
      2,
      Effect.fn("Items.edit")(
        function* (
          self: string,
          options: { readonly actor: Member; readonly change: ItemEdit }
        ): Effect.fn.Return<EditOutcome, S.SchemaError | D1Error> {
          const { actor, change } = options
          const at = yield* DateTime.now
          const activity = yield* random.uuidV4()
          const operator = yield* actingOperatorName
          const request = EditRequest.make({
            org: actor.organizationId,
            actor: actor.id,
            name: actor.name,
            id: self,
            activity,
            at,
            operator,
            edit: change
          })
          const [, edited] = yield* batch([editedLine(request), editItem(request)])
          const written = A.head(edited)
          if (O.isSome(written)) return EditOutcome.cases.Edited.make({ item: written.value })
          // Nothing was written: the item is gone, already says what the edit says, or was changed by someone else.
          const now = yield* findItem({ org: actor.organizationId, id: self })
          if (O.isNone(now)) return EditOutcome.cases.Missing.make({})
          const stored = now.value
          return sameAsEdit(stored, change)
            ? EditOutcome.cases.Same.make({ item: stored })
            : EditOutcome.cases.Changed.make({ item: stored })
        },
        storageRefused({ step: "Items.edit", during: "Write" })
      )
    )

    const edit: ItemStoreShape["edit"] = dual(3, (self: string, actor: Member, change: ItemEdit) =>
      editHandler(self, { actor, change })
    )
    const page: ItemStoreShape["page"] = dual(2, (self: ItemQuery, organizationId: OrganizationId) =>
      reads.page({ query: self, organizationId })
    )
    const facets: ItemStoreShape["facets"] = reads.facets
    return ItemStore.of({ page, facets, edit })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provide(Drizzle.layer))
