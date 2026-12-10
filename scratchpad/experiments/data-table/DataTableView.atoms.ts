/**
 * How the items table is laid out, apart from the atoms the tests read: it opens at the page's width, which only a
 * browser knows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"

import type { ColumnLayout, TableView } from "@beep/table-schema/TableView"

import { columnFormats } from "@inventory/data-table/FormatChoice.rules"
import { groupableColumns } from "@inventory/data-table/Group.rules"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import type { ViewChoices } from "@inventory/data-table/TableKeep.atoms"
import { keptView } from "@inventory/data-table/TableKeep.atoms"
import { layoutOf } from "@inventory/data-table/TableOpening.rules"
import { initialView } from "@inventory/data-table/TableView.rules"
import { calculationsOf } from "@inventory/data-table/TotalChoice.rules"
import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"

import { itemsKeep, summaryOf } from "./DataTable.atoms.ts"
import { itemsAround, itemsTable } from "./DataTable.data.tsx"
import { everyTypeKeep, everyTypeSummaryOf } from "./EveryType.atoms.ts"
import { everyTypeAround, everyTypeTable } from "./EveryType.data.tsx"

// Each column's format choices, by id, its calculations and the columns that may be grouped, which an address's
// `format`, `total` and `group` are read against; none when the table failed.
const choicesOf = <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>): ViewChoices => ({
  formats: columnFormats(columns),
  totals: A.map(columns, (column) => ({
    property: column.property.name,
    calculations: calculationsOf(column.metrics)
  })),
  groupable: groupableColumns(columns)
})

const opensAt: {
  (around: number): (layout: A.NonEmptyReadonlyArray<ColumnLayout>) => Atom.Atom<TableView>
  (layout: A.NonEmptyReadonlyArray<ColumnLayout>, around: number): Atom.Atom<TableView>
} = dual(2, (layout: A.NonEmptyReadonlyArray<ColumnLayout>, around: number): Atom.Atom<TableView> =>
  Atom.keepAlive(
    Atom.make((get): TableView =>
      initialView(layout, get.once(isNarrow) ? Number.POSITIVE_INFINITY : get.once(contentWidth), around)
    )
  )
)

/** The Items view and its reset point, opened at the page's width. */
export const itemsViewBinding = Result.map(itemsTable, (table) => {
  const opened = opensAt(layoutOf(table.definition), itemsAround)
  const { view, refused } = keptView(itemsKeep, opened, choicesOf(table.columns))
  return { table, opened, view, refused, summary: summaryOf(view) }
})

/** The Every type view and its reset point. */
export const everyTypeViewBinding = Result.map(everyTypeTable, (table) => {
  const opened = opensAt(layoutOf(table.definition), everyTypeAround)
  const { view, refused } = keptView(everyTypeKeep, opened, choicesOf(table.columns))
  return { table, opened, view, refused, summary: everyTypeSummaryOf(view) }
})

/** Whether a table's list is being asked again: never, as the experiment holds its rows. */
export const notWorking = Atom.make(false)
