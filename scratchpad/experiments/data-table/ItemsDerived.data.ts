/**
 * The items table's derived properties: Active (a yes or no) and Discontinued (a day, or Not set), the two facts
 * today's Items reads from the stored item's `stocking`, a union of three shapes the adapter refuses to type. Decision
 * a-table-may-add-a-derived-property.
 *
 * @packageDocumentation
 */
import * as O from "effect/Option"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"

import { catalogDayOf } from "./kit/CatalogValueTypes.data.ts"
import { Derivation, Derivations } from "@inventory/data-table/Derivation.rules"

// The stocking's day is the catalog's IsoDate, held as midnight UTC on the day, and is read as the table's Day through
// the same reading as every catalog day (`catalogDayOf`), so it always reads as the day written; one that did not would
// read as Not set rather than as another value.

/** The computations of the two properties Items reads from its stored row. */
export const itemsDerivations = Derivations.make({
  ItemIsActive: Derivation.of(
    StoredItem,
    { dataType: "Boolean", presence: "Required" },
    ["stocking"],
    (item) => isActive(item.stocking)
  ),
  ItemDiscontinuedOn: Derivation.of(
    StoredItem,
    { dataType: "Date", presence: "Optional" },
    ["stocking"],
    (item) => O.flatMap(discontinuedOn(item.stocking), catalogDayOf)
  )
})

/**
 * Active and Discontinued, computed from the stored item's stocking, as today's cells read them.
 *
 * @category data
 */
export const itemsDerived = Derivations.pick(itemsDerivations, {
  isActive: "ItemIsActive",
  discontinuedOn: "ItemDiscontinuedOn"
})
