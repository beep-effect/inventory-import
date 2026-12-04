/**
 * The items table's derived properties: Active (a yes or no) and Discontinued (a day, or Not set), the two facts
 * today's Items reads from the stored item's `stocking`, a union of three shapes the adapter refuses to type. Decision
 * a-table-may-add-a-derived-property.
 *
 * @packageDocumentation
 */
import * as O from "effect/Option"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"

import { catalogDayOf } from "./kit/CatalogValueTypes.data.ts"
import { Derived } from "./table/Derived.ts"

// The stocking's day is the catalog's IsoDate, held as midnight UTC on the day, and is read as the table's Day through
// the same reading as every catalog day (`catalogDayOf`), so it always reads as the day written; one that did not would
// read as Not set rather than as another value.

/**
 * Active and Discontinued, computed from the stored item's stocking, as today's `ItemCellActive` and
 * `ItemCellDiscontinued` read them.
 *
 * @category data
 */
export const itemsDerived = Derived.of<StoredItem>()(
  {
    isActive: { dataType: "Boolean", presence: "Required" },
    discontinuedOn: { dataType: "Date", presence: "Optional" }
  },
  {
    isActive: (item) => isActive(item.stocking),
    discontinuedOn: (item) => O.flatMap(discontinuedOn(item.stocking), catalogDayOf)
  },
  ["stocking"]
)
