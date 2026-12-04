/**
 * The table's primitives over the design system's table: a labelled region, the grid, its header and its rows. Each
 * reads a resolved table; none knows a row's type beyond its parameter.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type * as React from "react"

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
 * @since 0.0.0
 */
export interface Drawable<Row> {
  readonly metadata: Metadata<Row>
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
}

/**
 * What {@link Root} takes: the region's name and the table inside it.
 *
 * @category models
 * @since 0.0.0
 */
export interface RootProps {
  readonly label: string
  readonly children: React.ReactNode
}

/**
 * The table's region, named for a screen reader.
 *
 * @category components
 * @since 0.0.0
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
 * @since 0.0.0
 */
export interface HeaderCellProps<Row> {
  readonly column: ResolvedColumn<Row>
}

/**
 * One column's heading, on the right when its numbers are.
 *
 * @category components
 * @since 0.0.0
 */
export const HeaderCell = <Row,>(props: HeaderCellProps<Row>) => (
  <TableHead {...(alignsRight(props.column.property.definition.dataType) ? { className: "text-right" } : {})}>
    {props.column.label}
  </TableHead>
)

/**
 * What {@link Header} takes: the columns in order.
 *
 * @category models
 * @since 0.0.0
 */
export interface HeaderProps<Row> {
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
}

/**
 * The heading row.
 *
 * @category components
 * @since 0.0.0
 */
export const Header = <Row,>(props: HeaderProps<Row>) => (
  <TableHeader>
    <TableRow>
      {A.map(props.columns, (column) => (
        <HeaderCell key={column.property.name} column={column} />
      ))}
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
 * @since 0.0.0
 */
export interface RowProps<Row> {
  readonly table: Drawable<Row>
  readonly row: Row
}

/**
 * One row: a cell for each column, drawn by the level that resolved it.
 *
 * @category components
 * @since 0.0.0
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
 * @since 0.0.0
 */
export interface BodyProps<Row> {
  readonly table: Drawable<Row>
  readonly rows: ReadonlyArray<Row>
}

/**
 * The rows, each keyed by its primary key.
 *
 * @category components
 * @since 0.0.0
 */
export const Body = <Row,>(props: BodyProps<Row>) => {
  const key = keyOf(props.table)
  return (
    <TableBody>
      {A.map(props.rows, (row, index) => (
        <Row key={key(row, index)} table={props.table} row={row} />
      ))}
    </TableBody>
  )
}

/**
 * The grid: the heading row, then every row.
 *
 * @category components
 * @since 0.0.0
 */
export const Grid = <Row,>(props: BodyProps<Row>) => (
  <TableFrame>
    <Header columns={props.table.columns} />
    <Body table={props.table} rows={props.rows} />
  </TableFrame>
)
