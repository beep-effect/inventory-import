/**
 * The columns both edit writers change. Import-only values and the item's identity stay put.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"

import { stockingColumns, stockingToColumns } from "./stockingColumns.ts"

const { revision: _revision, sku: _sku, stocking: _stocking, lotTracked: _lotTracked, ...fields } = ItemEdit.fields

/**
 * The editable fields as D1 binds them, with the stocking pair and bit flags.
 *
 * @category constants
 */
export const editColumns = { ...fields, ...stockingColumns, lotTracked: S.BooleanFromBit }

/**
 * Split stocking into its stored columns for a hand edit.
 *
 * @category converting
 */
export const columnsOfEdit = ({ stocking, ...columns }: Omit<ItemEdit, "revision" | "sku" | "brand">) => ({
  ...columns,
  ...stockingToColumns(stocking)
})
