"use client"

import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { Column, RowData } from "@tanstack/react-table"
import { Subscribe } from "@tanstack/react-table"
import { PlusCircle, XCircle } from "lucide-react"
import * as React from "react"

import { tableParts } from "@inventory/ui/components/TableParts.data"
import { Button } from "@inventory/ui/components/button"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import type { ColumnSelectOption } from "@inventory/ui/components/data-table/data-table-types"
import { useDirection } from "@inventory/ui/components/direction"
import {
  Faceted,
  FacetedBadge,
  FacetedBadgeList,
  FacetedClear,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedTrigger,
  FacetedValue
} from "@inventory/ui/components/faceted"
import { Separator } from "@inventory/ui/components/separator"

interface DataTableFacetedFilterProps<TData extends RowData, TValue> {
  column?: Column<DataTableFeatures, TData, TValue>
  title?: string
  options: ColumnSelectOption[]
  multiple?: boolean
  readonly labels?: {
    readonly dialog: string
    readonly empty: string
    readonly clear: string
    readonly selected: (count: number) => string
    readonly count: (count: number) => string
  }
}

/**
 * Narrow table rows by choosing from the values offered for a column.
 *
 * @category constructors
 */
export function DataTableFacetedFilter<TData extends RowData, TValue>({
  column,
  ...props
}: DataTableFacetedFilterProps<TData, TValue>) {
  if (column === undefined) {
    return <DataTableFacetedFilterContent {...props} />
  }

  return (
    <Subscribe source={column.table.atoms.columnFilters} selector={() => column.getFilterValue()}>
      {(filterValue) => <DataTableFacetedFilterContent column={column} columnFilterValue={filterValue} {...props} />}
    </Subscribe>
  )
}

interface DataTableFacetedFilterContentProps<TData extends RowData, TValue> extends DataTableFacetedFilterProps<
  TData,
  TValue
> {
  columnFilterValue?: unknown
}

function DataTableFacetedFilterContent<TData extends RowData, TValue>({
  column,
  title = column?.columnDef.meta?.label ?? column?.id,
  options,
  multiple = false,
  columnFilterValue,
  labels
}: DataTableFacetedFilterContentProps<TData, TValue>) {
  const dir = useDirection()
  const selectedValues = A.isArray(columnFilterValue)
    ? A.filter(columnFilterValue, (value): value is string => typeof value === "string")
    : []
  const hasSelection = A.isReadonlyArrayNonEmpty(selectedValues)

  // An array with `multiple`, one value or `null` without; an empty choice clears the filter.
  function onValueChange(value: unknown) {
    const values = A.isArray(value)
      ? A.filter(value, P.isString)
      : P.isString(value) && Str.isNonEmpty(value)
        ? [value]
        : []
    column?.setFilterValue(A.isReadonlyArrayNonEmpty(values) ? values : undefined)
  }

  function onReset(event: React.MouseEvent) {
    event.stopPropagation()
    column?.setFilterValue(undefined)
  }

  // The popup's name is the catalog phrase "{$field} filter". The trigger needs that name too: a combobox is not
  // named by its visible text, and ui-sdk warns when the trigger has none. The values chosen describe it.
  const triggerName = labels?.dialog ?? (title === undefined ? undefined : `${title} filter`)
  const chosenId = React.useId()

  // One body for both kinds: ui-sdk's Select types `value` by `multiple`, so each kind gets its own root.
  const facetedBody = (
    <>
      <FacetedTrigger
        aria-label={triggerName}
        aria-describedby={hasSelection ? chosenId : undefined}
        render={<Button variant="outline" className={tableParts.DataTableFacetedFilterContent.className} />}
      >
        {hasSelection ? (
          <span
            aria-hidden="true"
            className="rounded-sm opacity-70 transition-opacity hover:opacity-100"
            onClick={onReset}
          >
            <XCircle />
          </span>
        ) : (
          <PlusCircle />
        )}
        <bdi className="truncate">{title}</bdi>
        {hasSelection && (
          <>
            <Separator
              orientation="vertical"
              className="mx-0.5 data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center"
            />
            <FacetedValue>
              {(selected) => (
                <FacetedBadgeList id={chosenId} className="min-w-0 flex-nowrap">
                  {selected.labels.length > 2 ? (
                    <FacetedBadge>
                      <bdi>{labels?.selected(selected.labels.length) ?? `${selected.labels.length} selected`}</bdi>
                    </FacetedBadge>
                  ) : (
                    A.map(selected.labels, (label) => (
                      <FacetedBadge key={label} className="max-w-40" title={label}>
                        <bdi className="truncate">{label}</bdi>
                      </FacetedBadge>
                    ))
                  )}
                </FacetedBadgeList>
              )}
            </FacetedValue>
          </>
        )}
      </FacetedTrigger>
      <FacetedContent aria-label={labels?.dialog ?? `${title} filter`} dir={dir} className="w-auto max-w-80 min-w-50">
        <FacetedInput placeholder={title} />
        <FacetedEmpty>{labels?.empty ?? "No results found."}</FacetedEmpty>
        <FacetedList className="max-h-full">
          <FacetedGroup className="max-h-75 scroll-py-1 overflow-x-hidden overflow-y-auto">
            {A.map(options, (option) => (
              <FacetedItem key={option.value} value={option.value}>
                {option.icon && <option.icon />}
                <bdi className="flex-1 truncate" title={option.label}>
                  {option.label}
                </bdi>
                <FacetedItemIndicator>
                  {option.count === undefined
                    ? undefined
                    : (labels?.count(option.count) ?? option.count.toLocaleString())}
                </FacetedItemIndicator>
              </FacetedItem>
            ))}
          </FacetedGroup>
          <FacetedClear>{labels?.clear ?? "Clear filters"}</FacetedClear>
        </FacetedList>
      </FacetedContent>
    </>
  )

  return multiple ? (
    <Faceted
      multiple
      value={selectedValues}
      onValueChange={onValueChange}
      // The choices as data, so the trigger shows their labels before the list first opens.
      items={A.map(options, ({ value, label }) => ({ value, label }))}
    >
      {facetedBody}
    </Faceted>
  ) : (
    <Faceted
      value={selectedValues[0] ?? null}
      onValueChange={onValueChange}
      // The choices as data, so the trigger shows their labels before the list first opens.
      items={A.map(options, ({ value, label }) => ({ value, label }))}
    >
      {facetedBody}
    </Faceted>
  )
}
