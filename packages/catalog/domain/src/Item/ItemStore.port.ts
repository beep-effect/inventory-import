/**
 * Legacy item reads for comparing the import table with the model's projections.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { ItemFacets, ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import type { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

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
     * import type * as Effect from "effect/Effect"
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
     * import type * as Effect from "effect/Effect"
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
}

/**
 * Reads of the items for the Items table, a page at a time, sorted and filtered by the database, so a list
 * of 50,000 items is never sent to the browser to be sorted there. Every method takes the organization explicitly. A filter the table holds half-typed (an operator that does
 * not suit its column, a value of the wrong shape) is left out, never an error.
 *
 * @category services
 */
export class ItemStore extends Context.Service<ItemStore, ItemStoreShape>()($I.id("ItemStore")) {}
