/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 1); no longer as its registry has it.
 *
 * @packageDocumentation
 */

"use client"

import * as A from "effect/Array"

import type { ReactTable, RowData } from "@tanstack/react-table"
import { Subscribe } from "@tanstack/react-table"
import { cn } from "cn"
import { Settings2 } from "lucide-react"
import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { useDirection } from "@inventory/ui/components/direction"
import {
  Faceted,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedTrigger
} from "@inventory/ui/components/faceted"

interface DataTableViewOptionsProps<TData extends RowData> extends React.ComponentProps<typeof FacetedContent> {
  table: ReactTable<DataTableFeatures, TData, unknown>
  disabled?: boolean
  readonly labels?: {
    readonly view: string
    readonly trigger: string
    readonly dialog: string
    readonly search: string
    readonly empty: string
  }
}

const english = {
  view: "View",
  trigger: "View columns",
  dialog: "Columns",
  search: "Search columns...",
  empty: "No columns found."
}

/**
 * Choose which table columns are visible.
 *
 * @category constructors
 */
export function DataTableViewOptions<TData extends RowData>({
  table,
  disabled,
  className,
  labels = english,
  ...props
}: DataTableViewOptionsProps<TData>) {
  const dir = useDirection()
  // Worked out in each draw: the table handed in is a new object in each draw of its owner, so upstream's memo on it
  // never kept anything.
  const columns = A.filter(
    table.getAllLeafColumns(),
    (column) => column.accessorFn !== undefined && column.getCanHide()
  )

  return (
    <Subscribe source={table.atoms.columnVisibility}>
      {(columnVisibility) => (
        <Faceted
          multiple
          value={A.map(
            A.filter(columns, (column) => columnVisibility[column.id] !== false),
            (column) => column.id
          )}
        >
          <FacetedTrigger asChild>
            <Button aria-label={labels.trigger} variant="outline" className="ms-auto" disabled={disabled}>
              <Settings2 className="text-muted-foreground" />
              {labels.view}
            </Button>
          </FacetedTrigger>
          <FacetedContent
            aria-label={labels.dialog}
            dir={dir}
            align="center"
            className={cn("w-44", className)}
            {...props}
          >
            <FacetedInput placeholder={labels.search} />
            <FacetedList>
              <FacetedEmpty>{labels.empty}</FacetedEmpty>
              <FacetedGroup>
                {A.map(columns, (column) => (
                  <FacetedItem key={column.id} value={column.id} onSelect={() => column.toggleVisibility()}>
                    <bdi className="truncate">{column.columnDef.meta?.label ?? column.id}</bdi>
                    <FacetedItemIndicator />
                  </FacetedItem>
                ))}
              </FacetedGroup>
            </FacetedList>
          </FacetedContent>
        </Faceted>
      )}
    </Subscribe>
  )
}
