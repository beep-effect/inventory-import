/**
 * A held list's heading and cell, drawn by the column definitions `ListTable.runtime.ts` makes.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import type { Column, RowData } from "@tanstack/react-table"
import type * as React from "react"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { kitChoices } from "./KitChoices.data.ts"
import { DataTableColumnHeader } from "./components/data-table/data-table-column-header.tsx"
import type { DataTableFeatures } from "./components/data-table/data-table-features.ts"

/** How a cell's text is set: a number, the record's name, a sentence, or plain text. */
const ListTableCellLook = LiteralKit(["Number", "Name", "Sentence", "Plain"])
/**
 * How a cell's text is set, as `ListTableCellLook`'s words.
 *
 * @category models
 */
export type ListTableCellLook = typeof ListTableCellLook.Type

/**
 * What `ListTableCell` takes: what it shows, its words on hover, and how its text is set.
 *
 * @category models
 */
export type ListTableCellProps = {
  readonly content: React.ReactNode
  /** Shown on hover. None: a cell that is plain text shows its own text, since the column may be too narrow for it. */
  readonly title: O.Option<string>
  readonly look: ListTableCellLook
}

// The record's name, first, in semibold; numbers at the right in tabular figures.
const cellStyles: Readonly<Record<ListTableCellLook, string>> = {
  Number: "block truncate text-right tabular-nums",
  Name: "block truncate font-semibold",
  Sentence: "block py-1 leading-snug whitespace-normal",
  Plain: "block truncate"
}
const cellClasses = kitChoices.listTableCell.bind(cellStyles)

/**
 * One cell of a held list's column that has a value.
 *
 * @category constructors
 */
export function ListTableCell(props: ListTableCellProps) {
  const hover = O.orElse(props.title, () => O.liftPredicate(props.content, P.isString))
  return (
    <span className={cellClasses[props.look]} {...R.getSomes({ title: hover })}>
      {props.content}
    </span>
  )
}

/**
 * What `ListTableCellHeader` takes: the table's column, and whether its values sit at the right.
 *
 * @category models
 */
export type ListTableCellHeaderProps<Row extends RowData> = {
  readonly column: Column<DataTableFeatures, Row, unknown>
  // literal-case: CSS text-align's word, as `ListColumn.align` passes it
  readonly align: "right" | undefined
}

/**
 * The sortable heading of a held list's column that has a value.
 *
 * @category constructors
 */
export function ListTableCellHeader<Row extends RowData>(props: ListTableCellHeaderProps<Row>) {
  return <DataTableColumnHeader column={props.column} className={props.align === "right" ? "justify-end" : undefined} />
}
