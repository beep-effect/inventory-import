/**
 * The "Today's" reference tab's state: which tab shows, and the rows today's table is given (the same sample's rows the
 * derived table holds). Deleting the `reference/` folder and the switch removes the tab.
 *
 * @packageDocumentation
 */
import * as Atom from "effect/reactivity/Atom"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { sampleRows } from "../DataTable.atoms.ts"
import type { ItemRow } from "../source/ItemsSource.service.ts"

/**
 * The tabs: the derived table, today's `ListTable` over the same rows for comparison, and the derived table of every
 * data type.
 *
 * @category models
 */
export const TableTab = LiteralKit(["Derived", "Todays", "EveryType"])

/**
 * Runtime type of {@link TableTab}.
 *
 * @category models
 */
export type TableTab = typeof TableTab.Type

/** The tab shown, the derived table first. */
export const shownTab = Atom.make<TableTab>(TableTab.Enum.Derived)

/** The selected sample's rows, none until they are read. */
export const todaysRows: Atom.Atom<ReadonlyArray<ItemRow>> = Atom.map(sampleRows, (rows) =>
  AsyncResult.getOrElse(rows, (): ReadonlyArray<ItemRow> => [])
)
