import * as AsyncResult from "effect/reactivity/AsyncResult"
/**
 * The "Today's" reference tab's state: which tab shows, and the rows today's table is given (the same sample's rows the
 * derived table holds). Deleting the `reference/` folder and the switch removes the tab.
 *
 * @packageDocumentation
 */
import * as Atom from "effect/reactivity/Atom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { sampleRows } from "../DataTable.atoms.ts"
import { $I } from "../internal/identity.ts"

/**
 * The tabs: the derived table, today's `ListTable` over the same rows for comparison, and the derived table of every
 * data type.
 *
 * @category models
 */
export const TableTab = LiteralKit(["Derived", "Todays", "EveryType"]).pipe(
  $I.annotate("TableTab", { description: "The scratch screen's tabs: the derived table, today's, and every type." })
)

/**
 * Runtime type of {@link TableTab}.
 *
 * @category models
 */
export type TableTab = typeof TableTab.Type

/** The tab shown, the derived table first. */
export const shownTab = Atom.make<TableTab>(TableTab.Enum.Derived)

/** The selected sample's stored items, whole (today's table reads their stocking), none until they are read. */
export const todaysRows: Atom.Atom<ReadonlyArray<StoredItem>> = Atom.map(sampleRows, (rows) =>
  AsyncResult.getOrElse(rows, (): ReadonlyArray<StoredItem> => [])
)
