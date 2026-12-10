/**
 * The item rows and derived values available to the table.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { RowOf, Without } from "@inventory/data-table/Metadata.rules"
import type { TableSource } from "@inventory/data-table/TableSource.rules"

import type { itemsDerived } from "../ItemsDerived.data.ts"
import { $I } from "../internal/identity.ts"

/**
 * An item as the items table reads it: the catalog's stored item, its stocking left out, with Active and Discontinued
 * derived from it.
 */
export type ItemRow = Without<StoredItem, "stocking"> & RowOf<(typeof itemsDerived)["properties"]>

/** The operations the Items screen uses to read the table. */
export interface ItemsSourceShape {
  readonly rows: TableSource<ItemRow>["rows"]
  readonly facets: TableSource<ItemRow>["facets"]
  readonly summary: TableSource<ItemRow>["summary"]
}

/**
 * The items table's source of rows. The screen depends on this tag only: the held source is provided today, and a
 * source that asks the database replaces it without the screen changing.
 */
export class ItemsSource extends Context.Service<ItemsSource, ItemsSourceShape>()($I.id("ItemsSource")) {}
