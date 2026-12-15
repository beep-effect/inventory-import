/**
 * What D1's `item` table keeps about items: the one edit a person makes by hand, which the items endpoint writes where
 * the server runs no model and follows the model's edit with where it does, and a page and the facets of what the
 * table holds, which only tests read since the Items page asks the model's queries. The D1 adapter is in
 * `catalog-host`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemFacets, ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { EditOutcome } from "./values/EditOutcome.value.ts"

/**
 * What the item store does, member by member.
 *
 * @category services
 */
export interface ItemStoreShape {
  /**
   * One page of the organization's items that hold every search word and pass the filters, and how many pages
   * and items they make in all. With a search and no order chosen, the items with the most words in their name
   * come first, then in their SKU, then by SKU.
   */
  readonly page: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Count results for a search in an empty catalog)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
     * import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const query = ItemQuery.make({ page: 1, perPage: 10, sorting: [], filters: [], joinOperator: "and", search: "bolt" })
     *
     * const program = Effect.gen(function* () {
     *   const service: ItemStoreShape = yield* ItemStore
     *   return yield* service.page(organizationId)(query)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.total // => 0
     * after.pageCount // => 0
     * ```
     */
    (organizationId: OrganizationId): (self: ItemQuery) => Effect.Effect<ItemPage, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Count results for a search in an empty catalog)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
     * import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const query = ItemQuery.make({ page: 1, perPage: 10, sorting: [], filters: [], joinOperator: "and", search: "bolt" })
     *
     * const program = Effect.gen(function* () {
     *   const service: ItemStoreShape = yield* ItemStore
     *   return yield* service.page(query, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after.total // => 0
     * after.pageCount // => 0
     * ```
     */
    (self: ItemQuery, organizationId: OrganizationId): Effect.Effect<ItemPage, StorageUnavailable>
  }
  /** Each category and unit in use with its count, and the lowest and highest quantity on hand and unit cost. */
  facets(organizationId: OrganizationId): Effect.Effect<ItemFacets, StorageUnavailable>
  /**
   * Changes one item to the values given, if it is still at the revision the person saw, with the audit line, in
   * one batch. The revision goes up, so the import that created the item can no longer take it back. Sending the
   * same edit again writes nothing.
   */
  readonly edit: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Return missing for a SKU outside the stored catalog)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as S from "effect/Schema"
     * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
     * import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
     * import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const edit = await Effect.runPromise(S.decodeEffect(ItemEdit)({
     *   revision: 1, sku: "BLT-0001", name: "Steel bolt", description: null, category: "Components", uom: "EA",
     *   unitCost: "1.25", quantityOnHand: 8, reorderPoint: null,
     *   stocking: { kind: "Active" }, lotTracked: false, firstReceivedOn: null, aisleLabel: null
     * }))
     *
     * const program = Effect.gen(function* () {
     *   const service: ItemStoreShape = yield* ItemStore
     *   return yield* service.edit(actor, edit)("missing-item")
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after._tag // => "Missing"
     * ```
     */
    (actor: Member, edit: ItemEdit): (self: string) => Effect.Effect<EditOutcome, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Return missing for a SKU outside the stored catalog)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     * import * as S from "effect/Schema"
     * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
     * import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
     * import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
     * const edit = await Effect.runPromise(S.decodeEffect(ItemEdit)({
     *   revision: 1, sku: "BLT-0001", name: "Steel bolt", description: null, category: "Components", uom: "EA",
     *   unitCost: "1.25", quantityOnHand: 8, reorderPoint: null,
     *   stocking: { kind: "Active" }, lotTracked: false, firstReceivedOn: null, aisleLabel: null
     * }))
     *
     * const program = Effect.gen(function* () {
     *   const service: ItemStoreShape = yield* ItemStore
     *   return yield* service.edit("missing-item", actor, edit)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after._tag // => "Missing"
     * ```
     */
    (self: string, actor: Member, edit: ItemEdit): Effect.Effect<EditOutcome, StorageUnavailable>
  }
}

/**
 * Reads of the items for the Items table, a page at a time, sorted and filtered by the database, so a list
 * of 50,000 items is never sent to the browser to be sorted there; and the one change a person makes to an item
 * by hand. Every method takes the organization explicitly. A filter the table holds half-typed (an operator that does
 * not suit its column, a value of the wrong shape) is left out, never an error.
 *
 * @category services
 */
export class ItemStore extends Context.Service<ItemStore, ItemStoreShape>()($I.id("ItemStore")) {}
