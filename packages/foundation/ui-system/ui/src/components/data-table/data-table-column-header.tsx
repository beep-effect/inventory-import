"use client"

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import type { Column, RowData, SortDirection, SortingState } from "@tanstack/react-table"
import { Subscribe } from "@tanstack/react-table"
import { cn } from "cn"
import { ChevronDown, ChevronUp, ChevronsUpDown, EyeOff } from "lucide-react"

import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { Menu, MenuCheckboxItem, MenuContent, MenuTrigger } from "@inventory/ui/components/menu"

interface DataTableColumnHeaderProps<TData extends RowData, TValue> extends Omit<
  React.ComponentProps<typeof MenuTrigger>,
  "className"
> {
  // Callers pass a class only for some columns, so an absent one may arrive as `undefined`.
  readonly className?: string | undefined
  column: Column<DataTableFeatures, TData, TValue>
  label?: string
  // Local addition: a second, quieter line under the label (the unit the values are in), and the label at the
  // trigger's end for a column of numbers, the sort mark before it, so the label lines up with its right-aligned values.
  unit?: string
  alignEnd?: boolean
  readonly labels?: {
    readonly ascending: string
    readonly descending: string
    readonly hide: string
  }
}

const english = { ascending: "Asc", descending: "Desc", hide: "Hide" }

/**
 * Identify a table column and access its heading controls.
 *
 * @category constructors
 */
export function DataTableColumnHeader<TData extends RowData, TValue>({
  column,
  label = column.columnDef.meta?.label ?? column.id,
  className,
  ...props
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort() && !column.getCanHide()) {
    return (
      // Local change: no native `title` (see below).
      <div className={cn("truncate", className)}>{label}</div>
    )
  }

  return (
    <Subscribe
      source={column.table.store}
      selector={(state) => ({
        isVisible: state.columnVisibility[column.id] !== false,
        sortDirection: getSortDirection(state.sorting, column.id)
      })}
    >
      {(headerState) => (
        <DataTableColumnHeaderMenu
          column={column}
          label={label}
          className={className}
          isVisible={headerState.isVisible}
          sortDirection={headerState.sortDirection}
          {...props}
        />
      )}
    </Subscribe>
  )
}

interface DataTableColumnHeaderMenuProps<TData extends RowData, TValue> extends DataTableColumnHeaderProps<
  TData,
  TValue
> {
  label: string
  isVisible: boolean
  sortDirection: SortDirection | "none"
}

function DataTableColumnHeaderMenu<TData extends RowData, TValue>({
  column,
  label,
  unit,
  alignEnd,
  className,
  isVisible,
  sortDirection,
  labels = english,
  ...props
}: DataTableColumnHeaderMenuProps<TData, TValue>) {
  function onSortDirectionChange(direction: SortDirection) {
    if (sortDirection === direction) {
      column.clearSorting()
      return
    }

    column.table.setSorting((prev) => {
      const sort = { id: column.id, desc: direction === "desc" }
      if (!column.getCanMultiSort()) return [sort]
      const next = [sort, ...A.filter(prev, (item) => item.id !== column.id)]
      const max = column.table.options.maxMultiSortColCount
      return P.isUndefined(max) ? next : A.take(next, max)
    })
  }

  return (
    <Menu>
      <MenuTrigger
        className={cn(
          // Local change: the trigger fills its header cell edge to edge (it was an inset pill, which left a strip of
          // the cell showing around it), and the focus ring is drawn inside the cell so the next cell does not cut it.
          "flex h-full min-h-9 w-full min-w-0 items-center justify-between gap-1.5 px-2 hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset data-open:bg-accent rtl:flex-row-reverse [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
          className
        )}
        // Local change: no native `title`; a column that cuts its label shows it in the app's own tooltip instead.
        {...props}
      >
        {unit === undefined ? (
          <bdi className={cn("truncate", alignEnd === true && "order-last")}>{label}</bdi>
        ) : (
          <span
            className={cn(
              "flex min-w-0 flex-col leading-tight",
              alignEnd === true ? "order-last items-end" : "items-start"
            )}
          >
            <bdi className="truncate">{label}</bdi>
            <bdi className="truncate text-xs font-normal text-muted-foreground">{unit}</bdi>
          </span>
        )}
        {column.getCanSort() &&
          (sortDirection === "desc" ? <ChevronDown /> : sortDirection === "asc" ? <ChevronUp /> : <ChevronsUpDown />)}
      </MenuTrigger>
      <MenuContent
        align="start"
        // Local change: under the cell with no gap, and never narrower than it.
        sideOffset={0}
        className="w-36 min-w-(--anchor-width)"
      >
        {column.getCanSort() && (
          <>
            <MenuCheckboxItem
              value="asc"
              className={menuItem}
              checked={sortDirection === "asc"}
              closeOnSelect
              onCheckedChange={() => onSortDirectionChange("asc")}
            >
              <ChevronUp />
              {labels.ascending}
            </MenuCheckboxItem>
            <MenuCheckboxItem
              value="desc"
              className={menuItem}
              checked={sortDirection === "desc"}
              closeOnSelect
              onCheckedChange={() => onSortDirectionChange("desc")}
            >
              <ChevronDown />
              {labels.descending}
            </MenuCheckboxItem>
          </>
        )}
        {column.getCanHide() && (
          <MenuCheckboxItem
            value="hide"
            className={menuItem}
            checked={!isVisible}
            closeOnSelect
            onCheckedChange={() => column.toggleVisibility(false)}
          >
            <EyeOff />
            {labels.hide}
          </MenuCheckboxItem>
        )}
      </MenuContent>
    </Menu>
  )
}

// The mark's place (right) comes from the menu component; here only the icon's colour.
const menuItem = "[&_svg:not([class*='text-'])]:text-muted-foreground"

const getSortDirection: {
  (columnId: string): (sorting: SortingState) => SortDirection | "none"
  (sorting: SortingState, columnId: string): SortDirection | "none"
} = dual(2, (sorting: SortingState, columnId: string): SortDirection | "none" =>
  O.match(
    A.findFirst(sorting, (sort) => sort.id === columnId),
    {
      onNone: () => "none",
      onSome: (sort) => (sort.desc ? "desc" : "asc")
    }
  )
)
