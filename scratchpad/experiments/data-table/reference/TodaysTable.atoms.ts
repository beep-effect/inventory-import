/**
 * The "Today's" reference tab's state: which tab shows, and the rows today's table is given (the same sample's rows the
 * derived table holds). Deleting the `reference/` folder and the switch removes the tab.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { sampleRows } from "../DataTable.atoms.ts"
import { $I } from "../internal/identity.ts"
import { todaysColumns } from "./TodaysColumns.data.tsx"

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
export declare namespace TableTab {
  export type Encoded = "Derived" | "Todays" | "EveryType"
}

/** The tab shown, the derived table first. */
export const shownTab = Atom.make<TableTab>(TableTab.Enum.Derived)

/** The selected sample's stored items, whole (today's table reads their stocking), none until they are read. */
export const todaysRows: Atom.Atom<ReadonlyArray<StoredItem>> = Atom.map(
  sampleRows,
  AsyncResult.match({
    onInitial: () => A.empty<StoredItem>(),
    // A read that failed keeps the rows of the read before it, if one came back.
    onFailure: (failed) =>
      O.match(failed.previousSuccess, { onNone: () => A.empty<StoredItem>(), onSome: (read) => read.value }),
    onSuccess: (read) => read.value
  })
)

/** The reference table’s column layout. */
export const columns = Atom.make(todaysColumns)
