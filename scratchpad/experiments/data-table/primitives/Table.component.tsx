/**
 * The table's primitives over the design system's table: a labelled region, the grid, its header and its rows. Each
 * reads a resolved table; none knows a row's type beyond its parameter.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import * as React from "react"

import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  Table as TableFrame,
  TableRow
} from "@inventory/ui/components/table"

import { Drawn } from "../table/Kit.ts"
import type { Metadata } from "../table/Metadata.ts"
import type { ResolvedColumn } from "../table/Resolve.ts"
import * as Cell from "./Cell.component.tsx"
import { alignsRight } from "./CellFormat.rules.ts"

/**
 * What the primitives read of a table: its metadata (the primary key and the title property) and its columns, resolved.
 *
 * @category models
 */
export interface Drawable<Row> {
  readonly metadata: Metadata<Row>
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
}

/**
 * What {@link Root} takes: the region's name and the table inside it.
 *
 * @category models
 */
export interface RootProps {
  readonly label: string
  readonly children: React.ReactNode
}

/**
 * The table's region, named for a screen reader.
 *
 * @category components
 */
export const Root = (props: RootProps) => (
  <section aria-label={props.label} className="flex min-w-0 flex-col gap-3">
    {props.children}
  </section>
)

/**
 * What {@link HeaderCell} takes: one resolved column.
 *
 * @category models
 */
export interface HeaderCellProps<Row> {
  readonly column: ResolvedColumn<Row>
  /** What the heading holds in place of its label: the column's menu, when the screen gives one. */
  readonly menu?: React.ReactNode
  /** How the rows are sorted by this column, when it is the sort's first key. */
  readonly sort?: "ascending" | "descending"
}

/**
 * One column's heading, on the right when its numbers are: its label, or the menu the screen gives it.
 *
 * @category components
 */
export const HeaderCell = <Row,>(props: HeaderCellProps<Row>) => (
  <TableHead
    {...(alignsRight(props.column.property.definition.dataType) ? { className: "text-right" } : {})}
    {...(props.sort === undefined ? {} : { "aria-sort": props.sort })}
  >
    {props.menu ?? props.column.label}
  </TableHead>
)

/**
 * What {@link Header} takes: the columns in order.
 *
 * @category models
 */
export interface HeaderProps<Row> {
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
  /** A column's heading, when the screen draws its own (a menu); else {@link HeaderCell} with the label. */
  readonly head?: (column: ResolvedColumn<Row>) => React.ReactNode
}

/**
 * The heading row.
 *
 * @category components
 */
export const Header = <Row,>(props: HeaderProps<Row>) => (
  <TableHeader>
    <TableRow>
      {A.map(props.columns, (column) =>
        props.head === undefined ? (
          <HeaderCell key={column.property.name} column={column} />
        ) : (
          <React.Fragment key={column.property.name}>{props.head(column)}</React.Fragment>
        )
      )}
    </TableRow>
  </TableHeader>
)

// A cell's classes: numbers on the right in figures that line up, the title in semibold, a refused value or a missing
// required one tinted red.
const cellClass = (numeric: boolean, title: boolean, refused: boolean): string =>
  pipe(
    [
      numeric ? "text-right tabular-nums" : "",
      title ? "font-semibold" : "",
      refused ? "bg-danger text-danger-foreground" : ""
    ],
    A.filter(Str.isNonEmpty),
    A.join(" ")
  )

const drawnCell = (drawn: Drawn): React.ReactNode =>
  Drawn.$match(drawn, {
    Blank: () => <Cell.Blank />,
    Missing: () => <Cell.Missing />,
    Shown: ({ element }) => element,
    Mismatch: ({ expected }) => <Cell.Mismatch expected={expected} />
  })

/**
 * What {@link Row} takes: the table and one row of it.
 *
 * @category models
 */
export interface RowProps<Row> {
  readonly table: Drawable<Row>
  readonly row: Row
}

/**
 * One row: a cell for each column, drawn by the level that resolved it.
 *
 * @category components
 */
export const Row = <Row,>(props: RowProps<Row>) => (
  <TableRow>
    {A.map(props.table.columns, (column) => {
      const drawn = column.draw(props.row)
      const className = cellClass(
        alignsRight(column.property.definition.dataType),
        column.property.name === props.table.metadata.objectType.titleProperty,
        Drawn.$is("Mismatch")(drawn) || Drawn.$is("Missing")(drawn)
      )
      return (
        <TableCell key={column.property.name} {...(Str.isNonEmpty(className) ? { className } : {})}>
          {drawnCell(drawn)}
        </TableCell>
      )
    })}
  </TableRow>
)

// A row's key: its primary key's value when it has a plain one, else its place in the list.
const keyOf =
  <Row,>(table: Drawable<Row>) =>
  (row: Row, index: number): string =>
    pipe(
      A.findFirst(table.metadata.ordered, (reader) => reader.name === table.metadata.objectType.primaryKey),
      O.flatMap((reader) => reader.get(row)),
      O.filter((value) => P.isString(value) || P.isNumber(value)),
      O.match({ onNone: () => `#${index}`, onSome: (value) => `${value}` })
    )

/**
 * What {@link Body} and {@link Grid} take: the table and its rows.
 *
 * @category models
 */
export interface BodyProps<Row> {
  readonly table: Drawable<Row>
  readonly rows: ReadonlyArray<Row>
  /** The one row drawn when there are no rows (the filters left none); nothing when not given. */
  readonly noMatch?: React.ReactNode
}

/**
 * What {@link Grid} takes: the rows, the headings' menus and the row for no match.
 *
 * @category models
 */
export interface GridProps<Row> extends BodyProps<Row> {
  readonly head?: (column: ResolvedColumn<Row>) => React.ReactNode
}

/**
 * The rows, each keyed by its primary key.
 *
 * @category components
 */
export const Body = <Row,>(props: BodyProps<Row>) => {
  const key = keyOf(props.table)
  return (
    <TableBody>
      {A.isReadonlyArrayEmpty(props.rows) && props.noMatch !== undefined
        ? props.noMatch
        : A.map(props.rows, (row, index) => <Row key={key(row, index)} table={props.table} row={row} />)}
    </TableBody>
  )
}

/**
 * The grid: the heading row, then every row.
 *
 * @category components
 */
export const Grid = <Row,>(props: GridProps<Row>) => (
  <TableFrame>
    <Header columns={props.table.columns} {...(props.head === undefined ? {} : { head: props.head })} />
    <Body table={props.table} rows={props.rows} {...(props.noMatch === undefined ? {} : { noMatch: props.noMatch })} />
  </TableFrame>
)
