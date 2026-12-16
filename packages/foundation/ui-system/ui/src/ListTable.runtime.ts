/**
 * The factory of one held list's atoms: from the columns and the rows it is given, the table's config and its column
 * definitions, each made again only when what it is made from changes, so the vendored table keeps its state (its
 * sort, its page, an open row) while the page around it is drawn again. It draws nothing: the heading and the cell of
 * a column are drawn by the `ListDrawing` it is handed, which `ListTable.component.tsx` makes of
 * `ListTableCell.component.tsx`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { ColumnDef, RowData } from "@tanstack/react-table"
import { createColumnHelper } from "@tanstack/react-table"
import type * as React from "react"

import { contentWidth } from "./ContentWidth.atoms.ts"
import { chrome, leastFlexible, pageSizes } from "./ListTable.data.ts"
import type { ListTableCellHeaderProps, ListTableCellProps } from "./ListTableCell.component.tsx"
import { createDataTableConfig } from "./components/data-table/data-table-config.ts"
import type { DataTableFeatures } from "./components/data-table/data-table-features.ts"
import type { ColumnSelectOption } from "./components/data-table/data-table-types.ts"

/**
 * One column of a held list. The first column is the record's name: semibold, and the card's heading on a phone.
 *
 * @category models
 */
export type ListColumn<Row> = {
  readonly id: string
  readonly label: string
  /** Pixels. Leave it out on one column to give it the room that is left. */
  readonly width: O.Option<number>
  // literal-case: CSS text-align's word, passed as it is to the kit's sticky-table align
  readonly align?: "right"
  /**
   * What the column sorts, filters and is searched by. Left out, the column only shows its cells (a column of row
   * buttons): it does not sort, filter, hide or take part in the search.
   */
  readonly value: O.Option<(row: Row) => string | number>
  /** What the cell shows. Left out, the value as text. */
  readonly cell: O.Option<(row: Row) => React.ReactNode>
  /** Shown on hover. Left out, a cell that is plain text shows its own text: the column may be too narrow for it. */
  readonly title: O.Option<(row: Row) => string>
  /** True when this row has nothing in this column: a phone card then leaves the line out. */
  readonly blank?: (row: Row) => boolean
  /** False for a column whose heading does not sort (a pair of values, a sentence). */
  readonly sortable?: boolean
  /** False for a column the search box does not look in (a time, a row number). */
  readonly searchable?: boolean
  /** A quick filter in the toolbar listing every value the rows have, with its count. For a column of few values. */
  readonly facet?: boolean
  /** Pinned at the end, so its buttons stay in reach when the table scrolls sideways. */
  readonly end?: boolean
  /** A column of sentences (a basis, a detail): shown whole, on as many lines as it takes, never cut to one. */
  readonly wrap?: boolean
}

/**
 * How a held list draws the heading and the cell of a column that has a value: the component file's, handed in.
 *
 * @category models
 */
export type ListDrawing = {
  readonly header: <Row extends RowData>(props: ListTableCellHeaderProps<Row>) => React.ReactNode
  readonly cell: (props: ListTableCellProps) => React.ReactNode
}

/**
 * What one list is made from: its columns, its rows, the widest its column of the page can be, and how it draws a
 * heading and a cell.
 *
 * @category models
 */
export type ListInput<Row extends RowData> = {
  readonly columns: Atom.Atom<ReadonlyArray<ListColumn<Row>>>
  readonly rows: Atom.Atom<ReadonlyArray<Row>>
  readonly maxWidth: number
  readonly addressId?: string
  readonly draw: ListDrawing
}

/** Every value a column has in these rows, with how many rows have it, for its quick filter. */
const optionsOf: {
  <Row>(value: (row: Row) => string | number): (rows: ReadonlyArray<Row>) => ColumnSelectOption[]
  <Row>(rows: ReadonlyArray<Row>, value: (row: Row) => string | number): ColumnSelectOption[]
} = dual(2, <Row>(rows: ReadonlyArray<Row>, value: (row: Row) => string | number): ColumnSelectOption[] => {
  // Local change: rows grouped by their text, each group an own entry, so a value such as "__proto__" is an option too.
  const groups = A.groupBy(rows, (row) => String(value(row)))
  const byLabel = Order.mapInput(
    Order.make<string>((a, b) => Str.localeCompare(b)(a)),
    ([text]: readonly [string, unknown]) => text
  )
  return A.map(A.sort(R.toEntries(groups), byLabel), ([text, group]) => ({
    label: Str.isEmpty(text) ? "Not set" : text,
    value: text,
    count: group.length
  }))
})

/**
 * What one list works out from the columns and the rows it is given: the table's config and its column definitions,
 * each made again only when what it is made from changes, so the vendored table keeps its state (its sort, its page,
 * an open row) while the page around it is drawn again.
 *
 * @category constructors
 */
export const makeList = <Row extends RowData>(input: ListInput<Row>) => {
  // The column without a width takes the room the others leave, never less than `leastFlexible`: only then does
  // the table scroll sideways inside its frame.
  const flexible = Atom.readable((get) => {
    const room = Math.min(get(contentWidth), input.maxWidth)
    const fixed = A.reduce(get(input.columns), 0, (total, column) =>
      O.match(column.width, { onNone: () => total, onSome: (width) => total + width })
    )
    return Math.max(leastFlexible, room - chrome - fixed)
  })
  // The config follows the columns' ids and what each does, not the array itself: columns made anew (their cells
  // follow the page's state) keep the table's order, its filters and its page.
  const shape = Atom.withEquality(
    Atom.map(input.columns, (columns) =>
      A.map(columns, (column) => ({
        id: column.id,
        sorts: O.isSome(column.value) && column.sortable !== false,
        facet: O.isSome(column.value) && column.facet === true
      }))
    ),
    (before, next) =>
      before.length === next.length &&
      A.every(before, (entry, index) => {
        const other = next[index]
        return entry.id === other?.id && entry.sorts === other.sorts && entry.facet === other.facet
      })
  )
  const config = Atom.map(shape, (columns) =>
    createDataTableConfig({
      columns: R.fromEntries(
        A.map(columns, (column) => [
          column.id,
          {
            ...(column.sorts ? {} : { enableSorting: false }),
            ...(column.facet ? { variant: "select" as const } : {})
          }
        ])
      ),
      ...R.getSomes({ id: O.fromUndefinedOr(input.addressId) }),
      defaultPageSize: pageSizes[1],
      pageSizeOptions: pageSizes,
      enableGlobalFilter: true
    })
  )
  const tableColumns = Atom.readable((get) => {
    const columns = get(input.columns)
    const rows = get(input.rows)
    const room = get(flexible)
    const col = createColumnHelper<DataTableFeatures, Row>()
    const first = columns[0]?.id
    return A.map(columns, (column): ColumnDef<DataTableFeatures, Row, unknown> => {
      const size = O.match(column.width, { onNone: () => room, onSome: (width) => width })
      const valueCell = O.match(column.value, {
        onNone: () => (_row: Row) => null,
        onSome: (value) => (row: Row) => String(value(row))
      })
      const show = O.match(column.cell, { onNone: () => valueCell, onSome: (cell) => cell })
      const value = column.value
      if (O.isNone(value)) {
        return col.display({
          id: column.id,
          header: column.label,
          cell: ({ row }) => show(row.original),
          meta: { label: column.label },
          enableHiding: false,
          size
        })
      }
      const look =
        column.align === "right" ? "Number" : column.id === first ? "Name" : column.wrap === true ? "Sentence" : "Plain"
      return col.accessor((row): unknown => value.value(row), {
        id: column.id,
        header: ({ column: header }) => input.draw.header({ column: header, align: column.align }),
        cell: ({ row }) =>
          input.draw.cell({
            content: show(row.original),
            title: O.map(column.title, (title) => title(row.original)),
            look
          }),
        meta: {
          label: column.label,
          ...(column.facet === true ? { options: optionsOf(rows, value.value) } : {})
        },
        enableHiding: column.id !== first,
        enableGlobalFilter: column.searchable !== false,
        size
      })
    })
  })
  return { config, tableColumns }
}
