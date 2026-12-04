/**
 * One cell of the totals row: a menu of the calculations the column offers, "None" first, and the result of the one
 * chosen, its name muted before it, whole or, where the column is too narrow for it, not drawn. With nothing chosen the cell is empty but for the first column's row count; the
 * menu's trigger says "Calculate" only while the pointer or the focus is on it. The result comes in drawn; the cell
 * knows no rows.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as O from "effect/Option"

import { cn } from "cn"
import type * as React from "react"

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"

import type { Calculation } from "../table/Totals.ts"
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
  /** The chosen calculation's result as drawn; with none chosen, what the cell reads anyway (the row count). */
  readonly result: React.ReactNode
  /** Lined up at the end, as the column's numbers are. */
  readonly end: boolean
  readonly onChoose: (calculation: O.Option<Calculation>) => void
}

/**
 * One totals cell and its menu.
 *
 * @category components
 */
export const DataTableTotal = (props: DataTableTotalProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      // The chosen calculation's name is said by the menu's name and on hover, whether or not the cell has room for it.
      aria-label={O.match(props.chosen, {
        onNone: () => `${totalsWords.menuFor} ${props.label}`,
        onSome: (calculation) => `${totalsWords.menuFor} ${props.label}: ${totalsWords.calculations[calculation]}`
      })}
      title={O.getOrUndefined(O.map(props.chosen, (calculation) => totalsWords.calculations[calculation]))}
      className={cn(
        "group/total flex h-full min-h-9 w-full min-w-0 items-baseline gap-1.5 px-2 py-2 tabular-nums hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset data-[state=open]:bg-accent",
        props.end ? "justify-end text-end" : "justify-start text-start"
      )}
    >
      {O.match(props.chosen, {
        onNone: () =>
          props.result === null ? (
            <span className="text-muted-foreground opacity-0 group-hover/total:opacity-100 group-focus-visible/total:opacity-100 group-data-[state=open]/total:opacity-100">
              {totalsWords.calculate}
            </span>
          ) : (
            <span className="truncate">{props.result}</span>
          ),
        onSome: (calculation) => (
          // The number is never cut short, and the calculation's name is read whole or not drawn ("S…" said nothing):
          // the line is one line high and lays out from its end, the number first, so a name that does not fit beside
          // the number wraps out of sight. The name stays on hover and in the menu.
          <span
            className={cn(
              "flex h-5 w-full min-w-0 flex-row-reverse flex-wrap items-baseline gap-x-1.5 overflow-hidden",
              props.end ? "justify-start" : "justify-end"
            )}
          >
            <span className="shrink-0">{props.result}</span>
            <span className="text-xs text-muted-foreground">{totalsWords.calculations[calculation]}</span>
          </span>
        )
      })}
    </DropdownMenuTrigger>
    <DropdownMenuContent align={props.end ? "end" : "start"} side="top" className="w-40">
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
