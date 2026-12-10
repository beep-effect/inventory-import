/**
 * What the Items table says before an edit saves, where a value changes what other cells of its row mean: a unit
 * picked for UoM is what Qty on hand and Reorder point are counted in (decision
 * a-cell-edit-of-uom-says-what-the-quantities-will-read). Only an override reads the row, so this is the UoM
 * column's, by the property it names.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import * as English from "@beep/locale/English"
import { EditValue } from "@beep/table-schema/Edit"

import { labels } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { formatWhole } from "@inventory/data-table/CellFormat.rules"
import { noticeWords } from "@inventory/data-table/EditWords.data"

import type { ItemRow } from "./ItemsSource.service.ts"

/**
 * What the quantities of a row will read in `unit`: "Qty on hand will read 2,455 EA; Reorder point 312 EA", without the
 * reorder point where the row has none.
 *
 * @category formatting
 */
export const uomNoticeSentence = (input: {
  readonly unit: string
  readonly quantity: number
  readonly reorder: O.Option<number>
}): string =>
  O.match(input.reorder, {
    onNone: () =>
      `${labels.quantityOnHand} ${noticeWords.willRead} ${formatWhole(input.quantity, English.formatters)} ${input.unit}`,
    onSome: (reorder) =>
      `${labels.quantityOnHand} ${noticeWords.willRead} ${formatWhole(input.quantity, English.formatters)} ${input.unit}; ${labels.reorderPoint} ${formatWhole(reorder, English.formatters)} ${input.unit}`
  })

/**
 * A notice of the Items table: given the row and the value its cell would save, what the person is told before it
 * saves; none where nothing else changes meaning.
 *
 * @category models
 */
export type ItemNotice = {
  (after: EditValue): (row: ItemRow) => O.Option<string>
  (row: ItemRow, after: EditValue): O.Option<string>
}

/**
 * The notice of a UoM pick: what the quantities will read in the unit picked; none for the unit the row already has.
 *
 * @category rules
 */
export const uomNotice: {
  (after: EditValue): (row: Pick<ItemRow, "uom" | "quantityOnHand" | "reorderPoint">) => O.Option<string>
  (row: Pick<ItemRow, "uom" | "quantityOnHand" | "reorderPoint">, after: EditValue): O.Option<string>
} = dual(2, (row: Pick<ItemRow, "uom" | "quantityOnHand" | "reorderPoint">, after: EditValue): O.Option<string> =>
  EditValue.guards.String(after) && after.value !== row.uom
    ? O.some(uomNoticeSentence({ unit: after.value, quantity: row.quantityOnHand, reorder: row.reorderPoint }))
    : O.none()
)

/**
 * The Items table's notices, by the property each column shows.
 *
 * @category data
 */
export const itemNotices: Readonly<Record<string, ItemNotice>> = { uom: uomNotice }

/**
 * The Items table's notice for one column, where it has one.
 *
 * @category getters
 */
export const itemNoticeOf = (property: string): O.Option<ItemNotice> => R.get(itemNotices, property)
