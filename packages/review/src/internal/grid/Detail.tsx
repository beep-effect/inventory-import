// The grid's own part: a row's detail, the columns with no room in the table, and an empty cell's default.
// `ReviewGrid.tsx` and `Row.tsx` draw them; nothing here is exported from the package.

import { TotalCells } from "@inventory/review/ReviewDraft"
import { cn } from "cn"
import * as O from "effect/Option"
import * as R from "effect/Record"
import { shownWith } from "@inventory/review/ReviewDraft"
import { CellValue, codeFace } from "../parts.tsx"
import { ReviewColumn } from "@inventory/review/ReviewTypes"
import type { RowView } from "@inventory/review/ReviewTypes"
import { cellText } from "./measure.ts"

/** The columns with no room in the table at this width, under their row: each label and its value, change and all. */
/** An empty cell that takes a default when imported: the default, quieter, and said to be one ("0 EA, default"). */
export function DefaultValue(props: {
  readonly column: ReviewColumn
  readonly value: string
  readonly cells: TotalCells
}) {
  return (
    <span className="text-muted-foreground">
      {shownWith(props.column, props.value, props.cells)}
      <span className="text-xs">, default</span>
    </span>
  )
}

export function Detail(props: { readonly view: RowView; readonly columns: ReadonlyArray<ReviewColumn> }) {
  const { view } = props
  return (
    // Lined up with the row's name: past the expand button and the row number.
    <dl className="flex flex-wrap gap-x-8 gap-y-1.5 py-2 pl-16">
      {props.columns.map((column) => (
        <div key={column.id} className="flex min-w-0 flex-col">
          <dt className="text-xs text-muted-foreground">
            {column.label}
            {O.match(column.unit, { onNone: () => null, onSome: (unit) => ` (${unit})` })}
          </dt>
          <dd className={cn("min-w-0 whitespace-normal", codeFace(column))}>
            <CellValue
              value={cellText(view.cells, column.id)}
              display={(text) => shownWith(column, text, view.cells)}
              mark={view.status === "out" ? O.none() : R.get(view.marks, column.id)}
              accepted={O.contains(view.decided, "accepted")}
              empty={O.match(column.byDefault, {
                onNone: () => <span className="text-muted-foreground">Not set</span>,
                onSome: (present) => <DefaultValue column={column} value={present} cells={view.cells} />
              })}
            />
          </dd>
        </div>
      ))}
    </dl>
  )
}
