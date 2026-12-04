/**
 * How the items table is laid out, apart from the atoms the tests read: it opens at the page's width, which only a
 * browser knows.
 *
 * @packageDocumentation
 */
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"

import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"

import { itemsKeep } from "./DataTable.atoms.ts"
import { itemsAround, itemsLayout, itemsTable } from "./DataTable.data.tsx"
import { everyTypeKeep } from "./EveryType.atoms.ts"
import { everyTypeAround, everyTypeLayout, everyTypeTable } from "./EveryType.data.tsx"
import { columnFormats } from "./table/FormatChoice.rules.ts"
import { keptView } from "./table/TableKeep.atoms.ts"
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

// Each column's format choices, by id, which an address's `format` is read against; none when the table failed.
const formatsOf = <Row>(table: Result.Result<{ readonly columns: ReadonlyArray<ResolvedColumn<Row>> }, unknown>) =>
  Result.match(table, { onFailure: () => [], onSuccess: (found) => columnFormats(found.columns) })

const keptItems = keptView(itemsKeep, openedView, formatsOf(itemsTable))

/** How the table is laid out: the view it opened with, as a heading's Hide and the View list change it. */
export const tableView = keptItems.view

/** What the address held for the view that could not be read, each with why. */
export const tableViewRefused = keptItems.refused

// The "Every type" table opens with every column: none steps aside, so the frame scrolls sideways.
const everyTypeOpened = Atom.keepAlive(
  Atom.make((get): TableView => initialView(everyTypeLayout, get.once(contentWidth), everyTypeAround))
)

/** How the "Every type" table is laid out, kept in its own atoms. */
export const everyTypeView = keptView(everyTypeKeep, everyTypeOpened, formatsOf(everyTypeTable)).view
