/**
 * The columns the edit projection mirrors into the import table. Import-only values and the item's identity stay put.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"

import { $I } from "./identity.ts"
import { stockingColumns, stockingToColumns } from "./stockingColumns.ts"

const { revision: _revision, sku: _sku, stocking: _stocking, lotTracked: _lotTracked, ...fields } = ItemEdit.fields

/**
 * The editable fields as D1 binds them, with the stocking pair and bit flags.
 *
 * @category constants
 */
export const editColumns = {
  ...fields,
  ...stockingColumns,
  lotTracked: S.BooleanFromBit.pipe(
    $I.annotate("LotTracked", { description: "Whether an item is tracked by lot, as a stored bit." })
  )
}

/**
 * Split stocking into its stored columns for a hand edit.
 *
 * @category converting
 */
export const columnsOfEdit = ({ stocking, ...columns }: Omit<ItemEdit, "revision" | "sku" | "brand">) => ({
  ...columns,
  ...stockingToColumns(stocking)
})
