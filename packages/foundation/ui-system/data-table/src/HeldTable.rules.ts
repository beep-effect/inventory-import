/**
 * What a table over a held list is made of: its typed columns, the atoms of its query, view and facets, and the
 * screen's choices for it (its quick filters, headings, filter menu order, words and display-only columns). The
 * `HeldTable` component draws any of these, so each list of the app (People, a review's rows) is one binding.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

import type { LocaleTag } from "@beep/locale/LocaleTag"
import type { ConditionKind } from "@beep/table-schema/Condition"
import type { Facet } from "@beep/table-schema/Facet"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import type { PropertyOrdering } from "@beep/table-schema/Ordering"
import type { TableQuery } from "@beep/table-schema/TableQuery"
import type { ColumnPin, TableView } from "@beep/table-schema/TableView"
import type { TableSummary } from "@beep/table-schema/Totals"

import type { CellEditKit } from "./CellEdit.atoms.ts"
import { alignsRight } from "./CellFormat.rules.ts"
import type { Held } from "./HoldInPlace.rules.ts"
import type { TableRows } from "./Interpret.rules.ts"
import type { Metadata } from "./Metadata.rules.ts"
import type { CountNoun } from "./QueryWords.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import type { DefinedTable } from "./Table.rules.ts"
import { HeadingMode } from "./values/HeadingMode.value.ts"

/**
 * What the menus read of a column: never its cells.
 *
 * @category models
 */
export type MenuColumn = Pick<ResolvedColumn<never>, "property" | "label" | "sortable" | "words" | "filters">

/**
 * What the Sort and Filter menus, the slider and the calendar need of a table.
 *
 * **Details**
 *
 * Its columns, its query, the facets' counts, and the filter menu's kinds.
 *
 * @category models
 */
export interface MenuBinding {
  /** Which table this is: a menu's own state is made again for each table. */
  readonly id: string
  readonly columns: ReadonlyArray<MenuColumn>
  readonly query: Atom.Writable<TableQuery>
  readonly facets: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Facet>, unknown>>
  /** A column the menu reads as another kind than its data type says. */
  readonly filterKinds: Readonly<Record<string, ConditionKind>>
  /** The columns with a slider or a calendar in the toolbar, after the quick filters. */
  readonly rangeFilters: ReadonlyArray<string>
  /** The table's own order when none is chosen; none for a table without one. */
  readonly defaultOrder: ReadonlyArray<PropertyOrdering>
  /** The reader's language: the menus say dates and numbers in it. */
  readonly locale: Atom.Atom<LocaleTag>
}

/**
 * A column the screen draws that is no property of the row.
 *
 * **Details**
 *
 * It cannot be sorted, filtered, hidden or searched, and it is held where its `pin` says.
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
 * The words of an empty row after a search: "No items match “drill” with these filters."
 *
 * @category models
 */
export interface NoneMatchSearchWords {
  readonly before: string
  readonly after: string
  readonly withFilters: string
  readonly end: string
}

/**
 * The words a held table says of itself.
 *
 * @category models
 */
export interface HeldTableWords {
  /** What one row and several rows are called in the count ("item", "items"). */
  readonly noun: CountNoun
  /** The search box's placeholder. */
  readonly search: string
  /** The empty row when the table holds rows and the filters leave none. */
  readonly noneMatch: string
  /** The empty row when the table holds rows and a search leaves none. */
  readonly noneMatchSearch: NoneMatchSearchWords
  /** The button in that row that clears the search when no filter is set. */
  readonly clearSearch: string
  /** The button in that row that clears both the search and the filters when a filter is set. */
  readonly showAll: string
  /** The empty row when the table holds no rows at all; the toolbar is not shown then. */
  readonly none: string
}

/**
 * One table over a held list, as `HeldTable` draws it.
 *
 * @category models
 */
export interface HeldTableBinding<Row> extends MenuBinding {
  /** What the table holds, for the screen reader and the skeleton. */
  readonly label: string
  readonly metadata: Metadata<Row>
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
  readonly view: Atom.Writable<TableView>
  /** The view the table opened with: a moved, pinned or sized column is undone back to it. */
  readonly opened: Atom.Atom<TableView>
  /** What the address held that could not be read, each with why. */
  readonly refused: Atom.Atom<ReadonlyArray<string>>
  /** The rows the query leaves; a refused query fails with `QueryRefused`. */
  readonly shown: Atom.Atom<AsyncResult.AsyncResult<TableRows<Row>, unknown>>
  /** Every row the table holds, shown under a refused query's note: never the rows of a filter that did not run. */
  readonly all: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Row>, unknown>>
  /** The totals row's summary under the query and the view. */
  readonly summary: Atom.Atom<AsyncResult.AsyncResult<TableSummary, unknown>>
  readonly quickFacets: ReadonlyArray<PropertyApiName>
  /** How each heading is drawn: a plain label, or the heading menu (at the end for a number). */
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
  /** Whether the list is being asked again: the search box shows it is working. */
  readonly working: Atom.Atom<boolean>
  readonly words: HeldTableWords
}

/**
 * What a held table's binding reads of its checked table.
 *
 * @category models
 */
export interface HeldOpening<Row> {
  readonly quickFacets: ReadonlyArray<PropertyApiName>
  readonly headings: Readonly<Record<string, HeadingMode>>
  readonly alwaysShown: ReadonlyArray<string>
  readonly filterKinds: Readonly<Record<string, ConditionKind>>
  readonly rangeFilters: ReadonlyArray<string>
  readonly defaultOrder: ReadonlyArray<PropertyOrdering>
  readonly rowKey: (row: Row) => string
  readonly titleOf: (row: Row) => string
}

/**
 * Reads the opening and the row's title and key from the checked table.
 *
 * **Details**
 *
 * A heading is a plain label where the definition says so, else a menu, at the end for a column of numbers. A row's key
 * and title are its primary key's and title property's text.
 *
 * @category projections
 */
export const openingOf = <Row>(table: DefinedTable<Row>): HeldOpening<Row> => {
  const { definition, metadata } = table
  const propertyText = (name: string) => {
    const reader = A.findFirst(metadata.ordered, (column) => column.name === name)
    return (row: Row): string =>
      reader.pipe(
        O.flatMap((found) => found.value(row)),
        O.match({ onNone: () => "", onSome: (value) => (P.isString(value) ? value : `${String(value)}`) })
      )
  }
  return {
    quickFacets: definition.opening.quickFacets,
    headings: R.fromEntries(
      A.map(A.zip(table.columns, definition.columns), ([column, specification]): readonly [string, HeadingMode] => [
        specification.property,
        specification.opening.plainHeading
          ? HeadingMode.Enum.Label
          : alignsRight(column.property.definition.dataType)
            ? HeadingMode.Enum.MenuEnd
            : HeadingMode.Enum.Menu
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
