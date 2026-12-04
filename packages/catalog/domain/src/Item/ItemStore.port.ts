/**
 * What the catalog keeps about items, as its handlers ask for it: a page of them sorted and filtered where they are
 * stored, the facets, and the one edit a person makes by hand. The D1 adapter is in `catalog-host`.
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
     * **Example** (Set up a later call)
     *
     * ```ts
     * import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
     *
     * const request = (service: ItemStoreShape, self: Parameters<ItemStoreShape["page"]>[0], organizationId: Parameters<ItemStoreShape["page"]>[1]) => service.page(organizationId)(self)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (organizationId: OrganizationId): (self: ItemQuery) => Effect.Effect<ItemPage, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Pass the input first)
     *
     * ```ts
     * import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
     *
     * const request = (service: ItemStoreShape, self: Parameters<ItemStoreShape["page"]>[0], organizationId: Parameters<ItemStoreShape["page"]>[1]) => service.page(self, organizationId)
     *
     * typeof request
     * // => "function"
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
     * **Example** (Set up a later call)
     *
     * ```ts
     * import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
     *
     * const request = (service: ItemStoreShape, self: Parameters<ItemStoreShape["edit"]>[0], actor: Parameters<ItemStoreShape["edit"]>[1], edit: Parameters<ItemStoreShape["edit"]>[2]) => service.edit(actor, edit)(self)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (actor: Member, edit: ItemEdit): (self: string) => Effect.Effect<EditOutcome, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Pass the input first)
     *
     * ```ts
     * import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
     *
     * const request = (service: ItemStoreShape, self: Parameters<ItemStoreShape["edit"]>[0], actor: Parameters<ItemStoreShape["edit"]>[1], edit: Parameters<ItemStoreShape["edit"]>[2]) => service.edit(self, actor, edit)
     *
     * typeof request
     * // => "function"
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
export class ItemStore extends Context.Service<ItemStore, ItemStoreShape>()(
  "@inventory/catalog-domain/Item/ItemStore.port/ItemStore"
) {}
