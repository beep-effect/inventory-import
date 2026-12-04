/**
 * What one derived table on the screen is made of: its typed columns, the atoms of its query, view and facets, and
 * the screen's choices for it (its quick filters, headings, filter menu order, words and display-only columns). The
 * items table and the "Every type" table are two of these, drawn by the same frame.
 *
 * @packageDocumentation
 */
import type * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

import type { PropertyApiName } from "./core/Identifier/Identifier.model.ts"
import type { ConditionKind } from "./table/Condition.ts"
import type { Facet } from "./table/Facet.ts"
import type { TableRows } from "./table/Interpret.rules.ts"
import type { Metadata } from "./table/Metadata.ts"
import type { ResolvedColumn } from "./table/Resolve.ts"
import type { TableQuery } from "./table/TableQuery.ts"
import type { ColumnPin } from "./table/TableView.ts"
import type { TableView } from "./table/TableView.ts"

/**
 * What the menus read of a column: never its cells.
 *
 * @category models
 */
export type MenuColumn = Pick<ResolvedColumn<never>, "property" | "label" | "sortable" | "words" | "filters">

/**
 * What the Sort and Filter menus, the slider and the calendar need of a table: its columns, its query, the facets'
 * counts, and the filter menu's order and kinds.
 *
 * @category models
 */
export interface MenuBinding {
  readonly columns: ReadonlyArray<MenuColumn>
  readonly query: Atom.Writable<TableQuery>
  readonly facets: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Facet>, unknown>>
  /** The columns the filter menu offers first, in this order; the rest after them. */
  readonly filterOrder: ReadonlyArray<string>
  /** A column the menu reads as another kind than its data type says (today's `variant: "select"`). */
  readonly filterKinds: Readonly<Record<string, ConditionKind>>
  /** The columns with a slider or a calendar in the strip above the table. */
  readonly rangeFilters: ReadonlyArray<string>
}

/**
 * A column the screen draws that is no property of the row (a held list's column with no `value`): it cannot be
 * sorted, filtered, hidden or searched.
 *
 * @category models
 */
export interface DisplayColumn<Row> {
  readonly id: string
  readonly label: string
  readonly width: number
  readonly pin: ColumnPin
  readonly cell: (row: Row) => React.ReactNode
  /** Nothing to say for this row: a card leaves the line out. */
  readonly blank: (row: Row) => boolean
}

/**
 * One derived table on the screen.
 *
 * @category models
 */
export interface TableBinding<Row> extends MenuBinding {
  /** What the table holds, for the screen reader and the skeleton ("Items"). */
  readonly label: string
  readonly metadata: Metadata<Row>
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
  readonly view: Atom.Writable<TableView>
  /** What the address held that could not be read, each with why. */
  readonly refused: Atom.Atom<ReadonlyArray<string>>
  /** The rows the query leaves; a refused query fails with `QueryRefused`. */
  readonly shown: Atom.Atom<AsyncResult.AsyncResult<TableRows<Row>, unknown>>
  /** Every row the table holds, shown under a refused query's note: never the rows of a filter that did not run. */
  readonly all: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Row>, unknown>>
  readonly quickFacets: ReadonlyArray<PropertyApiName>
  /** How each heading is drawn: a plain label, or today's heading menu (at the end for a number). */
  readonly headings: Readonly<Record<string, "Menu" | "MenuEnd" | "Label">>
  /** The columns the View list and a heading's Hide never offer. */
  readonly alwaysShown: ReadonlyArray<string>
  /** What the table cannot use of the page beside its columns. */
  readonly around: number
  readonly rowKey: (row: Row) => string
  /** The row's title, whole, for the title cell's hover when it is cut short. */
  readonly titleOf: (row: Row) => string
  readonly display: ReadonlyArray<DisplayColumn<Row>>
  readonly words: {
    readonly search: string
    /** The empty row when the table holds rows and none match. */
    readonly noneMatch: string
    /** The empty row when the table holds no rows at all; the toolbar is not shown then. */
    readonly none: string
  }
}
