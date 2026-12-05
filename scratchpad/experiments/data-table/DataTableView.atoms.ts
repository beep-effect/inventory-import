/**
 * How the items table is laid out, apart from the atoms the tests read: it opens at the page's width, which only a
 * browser knows.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"

import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"

import { itemsKeep, summaryOf } from "./DataTable.atoms.ts"
import { itemsAround, itemsLayout, itemsTable } from "./DataTable.data.tsx"
import { everyTypeKeep, everyTypeSummaryOf } from "./EveryType.atoms.ts"
import { everyTypeAround, everyTypeLayout, everyTypeTable } from "./EveryType.data.tsx"
import { columnFormats } from "./table/FormatChoice.rules.ts"
import { keptView } from "./table/TableKeep.atoms.ts"
import type { ViewChoices } from "./table/TableKeep.atoms.ts"
import { groupableColumns } from "./table/Group.rules.ts"
import { calculationsOf } from "./table/TotalChoice.rules.ts"
import { initialView } from "./table/TableView.rules.ts"
import type { ResolvedColumn } from "./table/Resolve.ts"
import type { TableView } from "./table/TableView.ts"

// The view the table opens with: today's Items columns at their widths, the ones that do not fit the page when it
// opens stepped aside (today's `fitting`, read once, as today's `firstFits`); on a phone every column, for the cards.
const openedView = Atom.keepAlive(
  Atom.make(
    (get): TableView =>
      initialView(itemsLayout, get.once(isNarrow) ? Number.POSITIVE_INFINITY : get.once(contentWidth), itemsAround)
  )
)

// Each column's format choices, by id, its calculations and the columns that may be grouped, which an address's
// `format`, `total` and `group` are read against; none when the table failed.
const choicesOf = <Row>(
  table: Result.Result<{ readonly columns: ReadonlyArray<ResolvedColumn<Row>> }, unknown>
): ViewChoices =>
  Result.match(table, {
    onFailure: () => ({ formats: [], totals: [], groupable: [] }),
    onSuccess: (found) => ({
      formats: columnFormats(found.columns),
      totals: A.map(found.columns, (column) => ({
        property: column.property.name,
        calculations: calculationsOf(column.metrics)
      })),
      groupable: groupableColumns(found.columns)
    })
  })

const keptItems = keptView(itemsKeep, openedView, choicesOf(itemsTable))

/** The view the items table opened with: what a moved, pinned or sized column is undone back to. */
export const tableOpened: Atom.Atom<TableView> = openedView

/** How the table is laid out: the view it opened with, as a heading's Hide and the View list change it. */
export const tableView = keptItems.view

/** What the address held for the view that could not be read, each with why. */
export const tableViewRefused = keptItems.refused

/** The totals row's summary of the items table under its query and view. */
export const tableSummary = summaryOf(tableView)

// The "Every type" table opens with every column: none steps aside, so the frame scrolls sideways.
const everyTypeOpened = Atom.keepAlive(
  Atom.make((get): TableView => initialView(everyTypeLayout, get.once(contentWidth), everyTypeAround))
)

/** The view the "Every type" table opened with. */
export const everyTypeOpenedView: Atom.Atom<TableView> = everyTypeOpened

/** How the "Every type" table is laid out, kept in its own atoms. */
export const everyTypeView = keptView(everyTypeKeep, everyTypeOpened, choicesOf(everyTypeTable)).view

/** The totals row's summary of the "Every type" table under its query and view. */
export const everyTypeSummary = everyTypeSummaryOf(everyTypeView)
