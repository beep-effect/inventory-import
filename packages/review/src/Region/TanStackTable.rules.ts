/**
 * Finds the original TanStack table behind the hook's copy and reads its columns by id. When there are no leaf
 * columns to find the original through, keep the table the caller gave us.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { Column, RowData, Table } from "@tanstack/react-table"

import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

/** The table's column of this id, if it has one. */
const column: {
  (id: string): <T extends RowData>(table: Table<DataTableFeatures, T>) => O.Option<Column<DataTableFeatures, T>>
  <T extends RowData>(table: Table<DataTableFeatures, T>, id: string): O.Option<Column<DataTableFeatures, T>>
} = dual(
  2,
  <T extends RowData>(table: Table<DataTableFeatures, T>, id: string): O.Option<Column<DataTableFeatures, T>> =>
    O.fromUndefinedOr(table.getColumn(id))
)

/**
 * The hook copies a TanStack table; its first leaf belongs to the original, when any leaf exists.
 *
 * @category constants
 */
export const TanStackTable = {
  core: <T extends RowData>(table: Table<DataTableFeatures, T>): Table<DataTableFeatures, T> =>
    table.getAllLeafColumns()[0]?.table ?? table,
  column
}
