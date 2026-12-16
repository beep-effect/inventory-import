/**
 * Today's quick filter (`data-table-faceted-filter.tsx`), carried over the table's own query: a button with the
 * column's name and the values ticked as badges, a popover that searches the values, each with how many rows it would
 * show, and Clear filters.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { PlusCircle, XCircle } from "lucide-react"
import * as React from "react"

import * as English from "@beep/locale/English"

import { Button } from "@inventory/ui/components/button"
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

/**
 * One entry of the list: the words shown, the key it is ticked by, and how many rows it would show (none while the
 * counts are on their way).
 *
 * @category models
 */
export interface FacetOption {
  readonly label: string
  readonly value: string
  readonly count: O.Option<number>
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
  /** Today's word overrides; each left out reads as today's English. */
  readonly labels?: {
    readonly dialog: string
    readonly empty: string
    readonly clear: string
    readonly selected: (count: number) => string
    readonly count: (count: number) => string
  }
}

/**
 * A column's quick filter.
 *
 * @category constructors
 */
export const DataTableFacetedFilter = (props: DataTableFacetedFilterProps) => {
  const dir = useDirection()
  const labels = O.fromUndefinedOr(props.labels)
  const hasSelection = A.isReadonlyArrayNonEmpty(props.selected)
  // A combobox is not named by the words inside it, so the trigger takes the popup's name, and the values chosen
  // describe it.
  const name = O.match(labels, { onNone: () => `${props.title} filter`, onSome: (words) => words.dialog })
  const chosenId = React.useId()
  const onValueChange = (value: string | string[] | undefined) =>
    props.onChange(
      A.isArray(value)
        ? value
        : O.match(O.fromUndefinedOr(value), {
            onNone: (): ReadonlyArray<string> => [],
            onSome: (one) => (Str.isNonEmpty(one) ? [one] : [])
          })
    )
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
      <FacetedTrigger
        aria-label={name}
        aria-describedby={hasSelection ? chosenId : undefined}
        render={<Button variant="outline" className="max-w-full shrink" />}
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
        <bdi className="truncate">{props.title}</bdi>
        {hasSelection && (
          <>
            <Separator orientation="vertical" className="mx-0.5 data-vertical:h-4 data-vertical:self-center" />
            <FacetedValue>
              {(selected) => (
                <FacetedBadgeList id={chosenId} className="min-w-0 flex-nowrap">
                  {selected.labels.length > 2 ? (
                    <FacetedBadge>
                      <bdi>
                        {O.match(labels, {
                          onNone: () => `${selected.labels.length} selected`,
                          onSome: (words) => words.selected(selected.labels.length)
                        })}
                      </bdi>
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
      <FacetedContent aria-label={name} dir={dir} className="w-auto max-w-80 min-w-50">
        <FacetedInput placeholder={props.title} />
        <FacetedList className="max-h-full">
          <FacetedEmpty>
            {O.match(labels, { onNone: () => "No results found.", onSome: (words) => words.empty })}
          </FacetedEmpty>
          <FacetedGroup className="max-h-75 scroll-py-1 overflow-x-hidden overflow-y-auto">
            {A.map(props.options, (option) => (
              <FacetedItem key={option.value} value={option.value}>
                <bdi className="flex-1 truncate" title={option.label}>
                  {option.label}
                </bdi>
                <FacetedItemIndicator>
                  {O.match(option.count, {
                    onNone: () => undefined,
                    onSome: (count) =>
                      O.match(labels, {
                        onNone: () => English.formatters.count(count),
                        onSome: (words) => words.count(count)
                      })
                  })}
                </FacetedItemIndicator>
              </FacetedItem>
            ))}
          </FacetedGroup>
          <FacetedClear>
            {O.match(labels, { onNone: () => "Clear filters", onSome: (words) => words.clear })}
          </FacetedClear>
        </FacetedList>
      </FacetedContent>
    </Faceted>
  )
}
