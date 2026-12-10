/**
 * What one derived table on the screen is made of: its typed columns, the atoms of its query, view and facets, and
 * the screen's choices for it (its quick filters, headings, filter menu order, words and display-only columns). The
 * items table and the "Every type" table are two of these, drawn by the same frame.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

import { LiteralKit } from "@beep/schema/LiteralKit"
import type { ConditionKind } from "@beep/table-schema/Condition"
import type { Facet } from "@beep/table-schema/Facet"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import type { PropertyOrdering } from "@beep/table-schema/Ordering"
import type { TableQuery } from "@beep/table-schema/TableQuery"
import type { ColumnPin } from "@beep/table-schema/TableView"
import type { TableView } from "@beep/table-schema/TableView"
import type { TableSummary } from "@beep/table-schema/Totals"

import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
import { alignsRight } from "@inventory/data-table/CellFormat.rules"
import type { Held } from "@inventory/data-table/HoldInPlace.rules"
import type { TableRows } from "@inventory/data-table/Interpret.rules"
import type { Metadata } from "@inventory/data-table/Metadata.rules"
import type { CountNoun } from "@inventory/data-table/QueryWords.rules"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import type { DefinedTable } from "@inventory/data-table/Table.rules"

import { $I } from "./internal/identity.ts"

/**
 * How today's table draws a heading: its menu (`Menu`), the same with its label at the end for a column of numbers
 * (`MenuEnd`), or its label alone for a column it does not sort from its heading (`Label`). A `Label` heading's menu
 * lists Format and Group by alone, where they apply (`headingEntries`).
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

/** Encoded heading modes. */
export declare namespace HeadingMode {
  export type Encoded = "Menu" | "MenuEnd" | "Label"
}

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
  /** The view the table opened with: a moved, pinned or sized column is undone back to it, and kept apart from it. */
  readonly opened: Atom.Atom<TableView>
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
  /** Editing in the cells, for a table that offers it: none draws every cell as it reads. */
  readonly edit: O.Option<Atom.Atom<CellEditKit<Row>>>
  /** The edited row held in its place while focus is in it: none while no row is held. */
  readonly hold: Atom.Writable<O.Option<Held<Row>>>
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

/**
 * Reads the opening and the row's title and key from the checked table for its browser binding.
 *
 * @category projections
 */
export const openingOf = <Row>(table: DefinedTable<Row>) => {
  const { definition, metadata } = table
  const heading: {
    (numeric: boolean): (plain: boolean) => HeadingMode
    (plain: boolean, numeric: boolean): HeadingMode
  } = dual(2, (plain: boolean, numeric: boolean): HeadingMode => (plain ? "Label" : numeric ? "MenuEnd" : "Menu"))
  const propertyText = (name: string) => {
    const reader = A.findFirst(metadata.ordered, (column) => column.name === name)
    // The row's text in the property; a row holding no text there has none to give.
    return (row: Row): string =>
      reader.pipe(
        O.flatMap((found) => found.value(row)),
        O.match({ onNone: () => "", onSome: (value) => (P.isString(value) ? value : "") })
      )
  }
  return {
    quickFacets: definition.opening.quickFacets,
    headings: R.fromEntries(
      A.map(A.zip(table.columns, definition.columns), ([column, specification]): readonly [string, HeadingMode] => [
        specification.property,
        heading(specification.opening.plainHeading, alignsRight(column.property.definition.dataType))
      ])
    ),
    alwaysShown: definition.opening.alwaysShown,
    filterKinds: R.fromEntries(
      A.getSomes(
        A.map(definition.columns, ({ property, opening }) =>
          O.map(opening.filterKind, (kind) => [property, kind] as const)
        )
      )
    ),
    rangeFilters: definition.opening.rangeFilters,
    defaultOrder: definition.opening.order,
    rowKey: propertyText(metadata.objectType.primaryKey),
    titleOf: propertyText(metadata.objectType.titleProperty)
  }
}
