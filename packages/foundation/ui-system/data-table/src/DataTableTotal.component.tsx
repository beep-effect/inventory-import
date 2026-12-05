/**
 * One cell of the totals row: a menu of the calculations the column offers, "None" first, and the result of the one
 * chosen, its name always shown in quiet small text on its own line above it, the result lined up with its column.
 * The row is one line high while nothing is chosen in it and two once anything is, each cell's words on the lower
 * line. With nothing chosen the cell is empty but for the first column's row count; the menu's trigger says
 * "Calculate" only while the pointer or the focus is on it. The result comes in drawn; the cell knows no rows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { cn } from "cn"
import type * as React from "react"

import type { Calculation } from "@beep/table-schema/Totals"

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"

import { returnFocusInPlace } from "./FocusAfterDraw.runtime.ts"
import { totalsWords } from "./TotalsWords.data.ts"

/**
 * What {@link DataTableTotal} takes.
 *
 * @category models
 */
export interface DataTableTotalProps {
  /** The column's label, for the menu's name ("Calculation under Unit cost"). */
  readonly label: string
  /** The calculations the column offers, in the order listed. */
  readonly offered: ReadonlyArray<Calculation>
  readonly chosen: O.Option<Calculation>
  /**
   * The chosen calculation's result as drawn; with none chosen, what the cell reads anyway (the row count). None when
   * there is nothing to read.
   */
  readonly result: O.Option<React.ReactNode>
  /** Lined up at the end, as the column's numbers are. */
  readonly end: boolean
  /** Whether the row is two lines high: any of its cells has a calculation chosen. */
  readonly twoLines: boolean
  readonly onChoose: (calculation: O.Option<Calculation>) => void
}

/**
 * One totals cell and its menu.
 *
 * @category constructors
 */
export const DataTableTotal = (props: DataTableTotalProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      // The grid's keys reach it (the table is one tab stop): never a Tab stop of its own.
      tabIndex={-1}
      data-grid-target=""
      // The chosen calculation's name is said by the menu's name and on hover, whether or not the cell has room for it.
      aria-label={O.match(props.chosen, {
        onNone: () => `${totalsWords.menuFor} ${props.label}`,
        onSome: (calculation) => `${totalsWords.menuFor} ${props.label}: ${totalsWords.calculations[calculation]}`
      })}
      {...O.match(props.chosen, {
        onNone: () => ({}),
        onSome: (calculation) => ({ title: totalsWords.calculations[calculation] })
      })}
      data-lines={props.twoLines ? "two" : "one"}
      className={cn(
        "group/total flex h-full w-full min-w-0 flex-col justify-end px-2 py-2 tabular-nums hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset data-[state=open]:bg-accent",
        props.twoLines ? "min-h-13" : "min-h-9",
        props.end ? "items-end text-end" : "items-start text-start"
      )}
    >
      {O.match(props.chosen, {
        onNone: () =>
          O.match(props.result, {
            onNone: () => (
              <span className="text-muted-foreground opacity-0 group-hover/total:opacity-100 group-focus-visible/total:opacity-100 group-data-[state=open]/total:opacity-100">
                {totalsWords.calculate}
              </span>
            ),
            onSome: (result) => <span className="truncate">{result}</span>
          }),
        onSome: (calculation) => (
          // The name on its own line, quiet and small, above the number; the number is never cut short.
          <>
            <span className="block max-w-full truncate text-xs leading-4 text-muted-foreground">
              {totalsWords.calculations[calculation]}
            </span>
            {O.match(props.result, {
              onNone: () => <span className="block whitespace-nowrap" />,
              onSome: (result) => <span className="block whitespace-nowrap">{result}</span>
            })}
          </>
        )
      })}
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align={props.end ? "end" : "start"}
      side="top"
      className="w-40"
      onCloseAutoFocus={returnFocusInPlace}
    >
      <DropdownMenuCheckboxItem checked={O.isNone(props.chosen)} onClick={() => props.onChoose(O.none())}>
        {totalsWords.none}
      </DropdownMenuCheckboxItem>
      <DropdownMenuSeparator />
      {A.map(props.offered, (calculation) => (
        <DropdownMenuCheckboxItem
          key={calculation}
          checked={O.contains(props.chosen, calculation)}
          onClick={() => props.onChoose(O.some(calculation))}
        >
          {totalsWords.calculations[calculation]}
        </DropdownMenuCheckboxItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
)
