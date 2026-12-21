/**
 * What the Items page reads of the catalog's model, where `ItemRows` stores it: one page of an organization's items,
 * searched, sorted and filtered with its total and page count read at the same moment, what the table's filters can
 * offer, and every item by SKU a page at a time. The D1 adapter is in `catalog-host`; the memory store
 * (`ItemRowStore.memory.ts`) reads the rows `ItemRows`' memory store holds.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { ItemFacets, ModelItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import type { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * What `ItemPages` does.
 *
 * @category services
 */
export interface ItemPagesShape {
  /**
   * One page of the organization's items that hold every search word and pass the filters, and how many pages and
   * items they make in all, read at the same moment. With a search and no order chosen, the items with the most
   * words in their name come first, then in their SKU, then by SKU. A filter half-typed is left out, never refused.
   *
   * **Example** (Count results for a search in an empty catalog)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import type { ItemPagesShape } from "@inventory/catalog-domain/Item/ItemPages.port"
   * import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
   * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   *
   * const query = ItemQuery.make({ page: 1, perPage: 10, sorting: [], filters: [], joinOperator: "and", search: "bolt" })
   *
   * const program = Effect.gen(function* () {
   *   const service: ItemPagesShape = yield* ItemPages
   *   return yield* service.page({ organizationId: OrganizationId.make("org-1"), query })
   * })
   * const after = await Effect.runPromise(program.pipe(Effect.provide(itemRowsMemory)))
   *
   * after.total // => 0
   * after.pageCount // => 0
   * ```
   */
  readonly page: (asked: {
    readonly organizationId: OrganizationId
    readonly query: ItemQuery
  }) => Effect.Effect<ModelItemPage, StorageUnavailable>
  /**
   * Each category, unit, active flag and lot-tracked flag in use with its count, the lowest and highest quantity on
   * hand and unit cost, and how many items there are in all.
   *
   * **Example** (Read the filters of an empty catalog)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import type { ItemPagesShape } from "@inventory/catalog-domain/Item/ItemPages.port"
   * import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
   * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   *
   * const program = Effect.gen(function* () {
   *   const service: ItemPagesShape = yield* ItemPages
   *   return yield* service.facets(OrganizationId.make("org-1"))
   * })
   * const after = await Effect.runPromise(program.pipe(Effect.provide(itemRowsMemory)))
   *
   * after.total // => 0
   * ```
   */
  readonly facets: (organizationId: OrganizationId) => Effect.Effect<ItemFacets, StorageUnavailable>
  /**
   * Up to `take` of the organization's items in the order of their SKU, after the SKU `after` names:
   * from the first when it is none.
   *
   * **Example** (Read the first items of an empty catalog)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import type { ItemPagesShape } from "@inventory/catalog-domain/Item/ItemPages.port"
   * import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
   * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   *
   * const program = Effect.gen(function* () {
   *   const service: ItemPagesShape = yield* ItemPages
   *   return yield* service.bySku({ organizationId: OrganizationId.make("org-1"), after: O.none(), take: 10 })
   * })
   * const after = await Effect.runPromise(program.pipe(Effect.provide(itemRowsMemory)))
   *
   * after.length // => 0
   * ```
   */
  readonly bySku: (asked: {
    readonly organizationId: OrganizationId
    readonly after: O.Option<string>
    readonly take: number
  }) => Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
}

/**
 * Where the Items page's queries read the items the catalog's model holds.
 *
 * **Details**
 *
 * It reads the rows `ItemRows` writes and nothing else: an item stored before the model held items is read only once
 * the one-time seed has sent its `CreateItem`. Every read takes the organization explicitly, and its condition is
 * joined outside the filters' group, so an "or" between filters never reaches another organization.
 *
 * **Gotchas**
 *
 * It never fails but with `StorageUnavailable`: a row whose record no longer decodes dies, as a routing defect would.
 *
 * @category services
 */
export class ItemPages extends Context.Service<ItemPages, ItemPagesShape>()($I.id("ItemPages")) {}
