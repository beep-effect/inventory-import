/**
 * Compares the editable fields of a stored item with a proposed edit.
 *
 * @packageDocumentation
 */

import * as BigDecimal from "effect/BigDecimal"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { Stocking, discontinuedOn } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

const sameStocking = S.toEquivalence(Stocking)

const sameStock: {
  (edit: ItemEdit): (item: StoredItem) => boolean
  (item: StoredItem, edit: ItemEdit): boolean
} = dual(
  2,
  (item: StoredItem, edit: ItemEdit): boolean =>
    BigDecimal.equals(item.unitCost, edit.unitCost)
    && item.quantityOnHand === edit.quantityOnHand
    && Eq.equals(item.reorderPoint, edit.reorderPoint)
    && sameStocking(item.stocking, edit.stocking)
    && Eq.equals(discontinuedOn(item.stocking), discontinuedOn(edit.stocking))
    && item.lotTracked === edit.lotTracked
    && Eq.equals(item.firstReceivedOn, edit.firstReceivedOn)
)

/** Whether the stored item already says what the edit says. */
export const sameAsEdit: {
  (item: StoredItem, edit: ItemEdit): boolean
  (edit: ItemEdit): (item: StoredItem) => boolean
} = dual(
  2,
  (item: StoredItem, edit: ItemEdit): boolean =>
    item.name === edit.name
    && Eq.equals(item.description, edit.description)
    && item.category === edit.category
    && item.uom === edit.uom
    && sameStock(item, edit)
)
