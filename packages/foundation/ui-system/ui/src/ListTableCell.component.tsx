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

import { DataTableColumnHeader } from "./components/data-table/data-table-column-header.tsx"
import type { DataTableFeatures } from "./components/data-table/data-table-features.ts"

/** How a cell's text is set: a number, the record's name, a sentence, or plain text. */
const ListTableCellLook = LiteralKit(["number", "name", "sentence", "plain"])
/** How a cell's text is set, as `ListTableCellLook`'s words. */
export type ListTableCellLook = typeof ListTableCellLook.Type

/** What `ListTableCell` takes: what it shows, its words on hover, and how its text is set. */
export type ListTableCellProps = {
  readonly content: React.ReactNode
  /** Shown on hover. None: a cell that is plain text shows its own text, since the column may be too narrow for it. */
  readonly title: O.Option<string>
  readonly look: ListTableCellLook
}

// The record's name, first, in semibold; numbers at the right in tabular figures.
const faces: Readonly<Record<ListTableCellLook, string>> = {
  number: "block truncate text-right tabular-nums",
  name: "block truncate font-semibold",
  sentence: "block py-1 leading-snug whitespace-normal",
  plain: "block truncate"
}

/** One cell of a held list's column that has a value. */
export function ListTableCell(props: ListTableCellProps) {
  const hover = O.orElse(props.title, () => O.liftPredicate(props.content, P.isString))
  return (
    <span className={faces[props.look]} {...R.getSomes({ title: hover })}>
      {props.content}
    </span>
  )
}

/** What `ListTableCellHeader` takes: the table's column, and whether its values sit at the right. */
export type ListTableCellHeaderProps<Row extends RowData> = {
  readonly column: Column<DataTableFeatures, Row, unknown>
  readonly align: "right" | undefined
}

/** The sortable heading of a held list's column that has a value. */
export function ListTableCellHeader<Row extends RowData>(props: ListTableCellHeaderProps<Row>) {
  return <DataTableColumnHeader column={props.column} className={props.align === "right" ? "justify-end" : undefined} />
}
