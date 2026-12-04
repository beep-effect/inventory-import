/**
 * What one derived table on the screen is made of: its typed columns, the atoms of its query, view and facets, and
 * the screen's choices for it (its quick filters, headings, filter menu order, words and display-only columns). The
 * items table and the "Every type" table are two of these, drawn by the same frame.
 *
 * @packageDocumentation
 */
import type * as AsyncResult from "effect/reactivity/AsyncResult"

import { LiteralKit } from "@beep/schema/LiteralKit"
import type * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

import type { PropertyApiName } from "./core/Identifier/Identifier.model.ts"
import type { PropertyOrdering } from "./core/Ordering/Ordering.model.ts"
import { $I } from "./internal/identity.ts"
import type { ConditionKind } from "./table/Condition.ts"
import type { Facet } from "./table/Facet.ts"
import type { TableRows } from "./table/Interpret.rules.ts"
import type { Metadata } from "./table/Metadata.ts"
import type { ResolvedColumn } from "./table/Resolve.ts"
import type { TableQuery } from "./table/TableQuery.ts"
import type { ColumnPin } from "./table/TableView.ts"
import type { TableView } from "./table/TableView.ts"
import type { TableSummary } from "./table/Totals.ts"
import type { CountNoun } from "./primitives/QueryWords.rules.ts"

/**
 * How a heading is drawn: today's heading menu (`Menu`), the same with its label at the end for a column of numbers
 * (`MenuEnd`), or its label alone for a column today's table does not sort from its heading (`Label`).
 *
 * @category models
 */
export const HeadingMode = LiteralKit(["Menu", "MenuEnd", "Label"]).pipe(
  $I.annotate("HeadingMode", { description: "How a heading is drawn: a menu, a menu at the end, or its label alone." })
)

/**
 * Runtime type of {@link HeadingMode}.
 *
 * @category models
 */
export type HeadingMode = typeof HeadingMode.Type

/**
 * Whether a heading opens today's heading menu (sort, hide, Format and Group by), or is its label alone.
 *
 * @category rules
 */
// PROVISIONAL PH1 (asked of Benjamin: should a column today's table does not sort from its heading still offer Format
// and Group by there): a `Label` heading stays a plain label, as today's, so it offers no Format and no Group by
// either; a column of them that groups is still grouped from the toolbar's Group menu.
export const headingHasMenu = (kind: HeadingMode): boolean => !HeadingMode.is.Label(kind)

/**
 * What the menus read of a column: never its cells.
 *
 * @category models
 */
export type MenuColumn = Pick<ResolvedColumn<never>, "property" | "label" | "sortable" | "words" | "filters">

/**
 * What the Sort and Filter menus, the slider and the calendar need of a table: its columns, its query, the facets'
 * counts, and the filter menu's kinds.
 *
 * @category models
 */
export interface MenuBinding {
  /** Which table this is: a menu's own state is made again for each table ("items", "every-type"). */
  readonly id: string
  readonly columns: ReadonlyArray<MenuColumn>
  readonly query: Atom.Writable<TableQuery>
  readonly facets: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Facet>, unknown>>
  /** A column the menu reads as another kind than its data type says (today's `variant: "select"`). */
  readonly filterKinds: Readonly<Record<string, ConditionKind>>
  /** The columns with a slider or a calendar in the toolbar, after the quick filters. */
  readonly rangeFilters: ReadonlyArray<string>
  /** The table's own order when none is chosen (today's Items: SKU ascending); none for a table without one. */
  readonly defaultOrder: ReadonlyArray<PropertyOrdering>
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
  /** The totals row's summary under the query and the view: the row count, each chosen calculation, the coverage. */
  readonly summary: Atom.Atom<AsyncResult.AsyncResult<TableSummary, unknown>>
  readonly quickFacets: ReadonlyArray<PropertyApiName>
  /** How each heading is drawn: a plain label, or today's heading menu (at the end for a number). */
  readonly headings: Readonly<Record<string, HeadingMode>>
  /** The columns the View list and a heading's Hide never offer. */
  readonly alwaysShown: ReadonlyArray<string>
  /** What the table cannot use of the page beside its columns. */
  readonly around: number
  readonly rowKey: (row: Row) => string
  /** The row's title, whole, for the title cell's hover when it is cut short. */
  readonly titleOf: (row: Row) => string
  readonly display: ReadonlyArray<DisplayColumn<Row>>
  readonly words: {
    /** What one row and several rows are called in the count ("item", "items"). */
    readonly noun: CountNoun
    readonly search: string
    /** The empty row when the table holds rows and none match. */
    readonly noneMatch: string
    /** The empty row when the table holds no rows at all; the toolbar is not shown then. */
    readonly none: string
  }
}
