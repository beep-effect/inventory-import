/**
 * Today's quick filter (`data-table-faceted-filter.tsx`), carried over the table's own query: a button with the
 * column's name and the values ticked as badges, a popover that searches the values, each with how many rows it would
 * show, and Clear filters.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Str from "effect/String"

import { PlusCircle, XCircle } from "lucide-react"
import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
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

/**
 * One entry of the list: the words shown, the key it is ticked by, and how many rows it would show (none while the
 * counts are on their way).
 *
 * @category models
 */
export interface FacetOption {
  readonly label: string
  readonly value: string
  readonly count: number | undefined
}

/**
 * What {@link DataTableFacetedFilter} takes.
 *
 * @category models
 */
export interface DataTableFacetedFilterProps {
  readonly title: string
  readonly options: ReadonlyArray<FacetOption>
  /** The keys ticked now. */
  readonly selected: ReadonlyArray<string>
  /** The keys ticked after a change; none clears the filter. */
  readonly onChange: (values: ReadonlyArray<string>) => void
}

/**
 * A column's quick filter.
 *
 * @category components
 */
export const DataTableFacetedFilter = (props: DataTableFacetedFilterProps) => {
  const hasSelection = A.isReadonlyArrayNonEmpty(props.selected)
  const onValueChange = (value: string | string[] | undefined) =>
    props.onChange(A.isArray(value) ? value : value !== undefined && Str.isNonEmpty(value) ? [value] : [])
  const onReset = (event: React.MouseEvent) => {
    event.stopPropagation()
    props.onChange([])
  }
  return (
    <Faceted
      value={A.fromIterable(props.selected)}
      onValueChange={onValueChange}
      items={A.map(props.options, (option) => ({ label: option.label, value: option.value }))}
      multiple
    >
      <FacetedTrigger asChild>
        <Button variant="outline" className="max-w-full shrink">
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
          <bdi className="truncate">{props.title}</bdi>
          {hasSelection && (
            <>
              <Separator orientation="vertical" className="mx-0.5 data-vertical:h-4 data-vertical:self-center" />
              <FacetedValue>
                {(selected) => (
                  <FacetedBadgeList className="min-w-0 flex-nowrap">
                    {selected.length > 2 ? (
                      <FacetedBadge>
                        <bdi>{`${selected.length} selected`}</bdi>
                      </FacetedBadge>
                    ) : (
                      A.map(selected, (item) => (
                        <FacetedBadge key={item.value} className="max-w-40" title={item.label}>
                          <bdi className="truncate">{item.label}</bdi>
                        </FacetedBadge>
                      ))
                    )}
                  </FacetedBadgeList>
                )}
              </FacetedValue>
            </>
          )}
        </Button>
      </FacetedTrigger>
      <FacetedContent aria-label={`${props.title} filter`} className="w-auto max-w-80 min-w-50">
        <FacetedInput placeholder={props.title} />
        <FacetedList className="max-h-full">
          <FacetedEmpty>No results found.</FacetedEmpty>
          <FacetedGroup className="max-h-75 scroll-py-1 overflow-x-hidden overflow-y-auto">
            {A.map(props.options, (option) => (
              <FacetedItem key={option.value} value={option.value}>
                <bdi className="flex-1 truncate" title={option.label}>
                  {option.label}
                </bdi>
                <FacetedItemIndicator>
                  {option.count === undefined ? undefined : option.count.toLocaleString()}
                </FacetedItemIndicator>
              </FacetedItem>
            ))}
          </FacetedGroup>
          <FacetedClear>Clear filters</FacetedClear>
        </FacetedList>
      </FacetedContent>
    </Faceted>
  )
}
