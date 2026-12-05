/**
 * Today's "is between" boxes of the filter menu (`data-table-range-filter.tsx`), carried over a row of the menu: two
 * number boxes with "to" between them, each marked after half a second while the two cannot be read as a range.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"

import { cn } from "cn"
import * as React from "react"

import { oneTimer } from "@inventory/ui/components/data-table/data-table-state"
import { Input } from "@inventory/ui/components/input"

import { boundsDraftOf } from "./DataTableSliderFilter.atoms.ts"
import { boxText, getRangeFilterBounds, getValidRangeFilterBounds } from "./RangeFilter.rules.ts"
import { isBlankText } from "./Text.rules.ts"
import { BoundsDraft, RangeBoxText } from "./values/BoundsDraft.value.ts"

const INVALID_RING_DELAY_MS = 500

/**
 * What {@link DataTableRangeFilter} takes.
 *
 * @category models
 */
export interface DataTableRangeFilterProps extends Omit<React.ComponentProps<"div">, "onChange"> {
  /** The column's name, for the boxes' names. */
  readonly label: string
  readonly inputId: string
  /** The column's lowest and highest value, shown in the empty boxes; "Min" and "Max" without them. */
  readonly bounds: O.Option<readonly [number, number]>
  /** The two ends as typed, none where none is. */
  readonly value: readonly [O.Option<string>, O.Option<string>]
  readonly onChange: (value: readonly [string, string]) => void
}

/**
 * The two ends of a number range in the filter menu.
 *
 * @category constructors
 */
export const DataTableRangeFilter = ({
  label,
  inputId,
  bounds,
  value,
  onChange,
  onBlur,
  className,
  ...props
}: DataTableRangeFilterProps) => {
  const [startValue, endValue] = [getInputValue(value[0]), getInputValue(value[1])]
  // The boxes' drafts and the ring's delay are atoms of this filter's own; the delay is cleared when it leaves.
  const instance = React.useId()
  const [draft, setDraft] = useAtom(boundsDraftOf(instance))
  const invalidTimer = useAtomValue(oneTimer(instance))
  const setBoxes: {
    (end: RangeBoxText): (start: RangeBoxText) => void
    (start: RangeBoxText, end: RangeBoxText): void
  } = dual(2, (start: RangeBoxText, end: RangeBoxText): void =>
    setDraft((previous) => BoundsDraft.make({ start, end, showInvalid: previous.showInvalid }))
  )
  const setShowInvalid = (next: boolean) =>
    setDraft((previous) => BoundsDraft.make({ start: previous.start, end: previous.end, showInvalid: next }))
  const settled = RangeBoxText.cases.Settled.make({})
  const getInputValues: {
    (end: RangeBoxText): (start: RangeBoxText) => [string, string]
    (start: RangeBoxText, end: RangeBoxText): [string, string]
  } = dual(2, (start: RangeBoxText, end: RangeBoxText): [string, string] => [
    boxText(start, startValue),
    boxText(end, endValue)
  ])
  const [startInput, endInput] = getInputValues(draft.start, draft.end)

  function onInvalidChange(isInvalid: boolean) {
    invalidTimer.cancel()
    if (!isInvalid) {
      setShowInvalid(false)
      return
    }
    if (draft.showInvalid) return
    invalidTimer.start(() => setShowInvalid(true), INVALID_RING_DELAY_MS)
  }

  // An end with no number is written empty.
  function onBoundsUpdate([start, end]: readonly [O.Option<number>, O.Option<number>]) {
    onChange([O.match(start, { onNone: () => "", onSome: String }), O.match(end, { onNone: () => "", onSome: String })])
  }

  const onDraftChange: {
    (text: string): (index: 0 | 1) => void
    (index: 0 | 1, text: string): void
  } = dual(2, (index: 0 | 1, text: string): void => {
    const typed = RangeBoxText.cases.Typed.make({ text })
    const [start, end] = index === 0 ? [typed, draft.end] : [draft.start, typed]
    setBoxes(start, end)

    const nextBounds = getValidRangeFilterBounds(getInputValues(start, end), {})
    O.match(nextBounds, { onNone: () => undefined, onSome: onBoundsUpdate })
    onInvalidChange(O.isNone(nextBounds))
  })

  function onDraftCommit() {
    if (RangeBoxText.guards.Settled(draft.start) && RangeBoxText.guards.Settled(draft.end)) return

    onBoundsUpdate(getRangeFilterBounds([startInput, endInput], {}))
    setBoxes(settled, settled)
    onInvalidChange(false)
  }

  function onContainerBlur(event: React.FocusEvent<HTMLDivElement>) {
    onBlur?.(event)
    if (event.currentTarget.contains(event.relatedTarget)) return
    onDraftCommit()
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") onDraftCommit()
  }

  return (
    <div
      data-slot="data-table-range-filter"
      className={cn("flex w-full items-center gap-2", className)}
      {...props}
      onBlur={onContainerBlur}
    >
      <Input
        id={`${inputId}-min`}
        type="number"
        aria-label={`${label} minimum value`}
        aria-invalid={(draft.showInvalid && RangeBoxText.guards.Typed(draft.start)) || undefined}
        data-slot="data-table-range-filter-min"
        inputMode="numeric"
        placeholder={O.match(bounds, { onNone: () => "Min", onSome: ([min]) => min.toString() })}
        className="w-full min-w-20"
        value={startInput}
        onChange={(event) => onDraftChange(0, event.target.value)}
        onKeyDown={onInputKeyDown}
      />
      <span data-slot="data-table-range-filter-separator" className="shrink-0 text-sm text-muted-foreground">
        to
      </span>
      <Input
        id={`${inputId}-max`}
        type="number"
        aria-label={`${label} maximum value`}
        aria-invalid={(draft.showInvalid && RangeBoxText.guards.Typed(draft.end)) || undefined}
        data-slot="data-table-range-filter-max"
        inputMode="numeric"
        placeholder={O.match(bounds, { onNone: () => "Max", onSome: ([, max]) => max.toString() })}
        className="w-full min-w-20"
        value={endInput}
        onChange={(event) => onDraftChange(1, event.target.value)}
        onKeyDown={onInputKeyDown}
      />
    </div>
  )
}

// An end as its box shows it: as typed where it reads as a number or holds only spaces, else empty, and empty where none
// is typed.
function getInputValue(value: O.Option<string>) {
  return O.match(value, {
    onNone: () => "",
    onSome: (typed) =>
      isBlankText(typed) ||
      Num.parse(typed).pipe(
        O.filter((number) => !Number.isNaN(number)),
        O.isSome
      )
        ? typed
        : ""
  })
}
