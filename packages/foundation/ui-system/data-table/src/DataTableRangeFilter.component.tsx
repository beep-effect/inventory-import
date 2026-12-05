/**
 * Today's "is between" boxes of the filter menu (`data-table-range-filter.tsx`), carried over a row of the menu: two
 * number boxes with "to" between them, each marked after half a second while the two cannot be read as a range.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { cn } from "cn"
import * as React from "react"

import { boundsDraft, oneTimer } from "@inventory/ui/components/data-table/data-table-state"
import { Input } from "@inventory/ui/components/input"

import { getRangeFilterBounds, getValidRangeFilterBounds } from "./RangeFilter.rules.ts"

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
  /** The two ends as typed, empty where none is. */
  readonly value: readonly [string, string]
  readonly onChange: (value: readonly [string, string]) => void
}

/**
 * The two ends of a number range in the filter menu.
 *
 * @category components
 */
export const DataTableRangeFilter = ({
  label,
  inputId,
  bounds: boundsOption,
  value,
  onChange,
  onBlur,
  className,
  ...props
}: DataTableRangeFilterProps) => {
  const bounds = O.getOrUndefined(boundsOption)

  const [startValue, endValue] = A.map(value, getInputValue)
  // The boxes' drafts and the ring's delay are atoms of this filter's own; the delay is cleared when it leaves.
  const instance = React.useId()
  const [{ drafts, showInvalid }, setBounds] = useAtom(boundsDraft(instance))
  const invalidTimer = useAtomValue(oneTimer(instance))
  const setDrafts = (next: readonly [string | null, string | null]) =>
    setBounds((previous) => ({ ...previous, drafts: next }))
  const setShowInvalid = (next: boolean) => setBounds((previous) => ({ ...previous, showInvalid: next }))
  const [startInput, endInput] = getInputValues(drafts)

  function onInvalidChange(isInvalid: boolean) {
    invalidTimer.cancel()
    if (!isInvalid) {
      setShowInvalid(false)
      return
    }
    if (showInvalid) return
    invalidTimer.start(() => setShowInvalid(true), INVALID_RING_DELAY_MS)
  }

  function getInputValues(nextDrafts: readonly [string | null, string | null]): [string, string] {
    return [nextDrafts[0] ?? startValue ?? "", nextDrafts[1] ?? endValue ?? ""]
  }

  function onBoundsUpdate([start, end]: readonly [number | undefined, number | undefined]) {
    onChange([start?.toString() ?? "", end?.toString() ?? ""])
  }

  const onDraftChange: {
    (value: string): (index: 0 | 1) => void
    (index: 0 | 1, value: string): void
  } = dual(2, (index: 0 | 1, value: string): void => {
    const nextDrafts: [string | null, string | null] = index === 0 ? [value, drafts[1]] : [drafts[0], value]
    setDrafts(nextDrafts)

    const nextBounds = getValidRangeFilterBounds(getInputValues(nextDrafts), {})
    O.match(nextBounds, { onNone: () => undefined, onSome: onBoundsUpdate })
    onInvalidChange(O.isNone(nextBounds))
  })

  function onDraftCommit() {
    if (drafts[0] === null && drafts[1] === null) return

    onBoundsUpdate(getRangeFilterBounds([startInput, endInput], {}))
    setDrafts([null, null])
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
        aria-invalid={(showInvalid && drafts[0] !== null) || undefined}
        data-slot="data-table-range-filter-min"
        inputMode="numeric"
        placeholder={bounds?.[0]?.toString() ?? "Min"}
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
        aria-invalid={(showInvalid && drafts[1] !== null) || undefined}
        data-slot="data-table-range-filter-max"
        inputMode="numeric"
        placeholder={bounds?.[1]?.toString() ?? "Max"}
        className="w-full min-w-20"
        value={endInput}
        onChange={(event) => onDraftChange(1, event.target.value)}
        onKeyDown={onInputKeyDown}
      />
    </div>
  )
}

function getInputValue(value: string) {
  if (Str.isEmpty(Str.trim(value))) return value
  return Num.parse(value).pipe(
    O.filter((number) => !Number.isNaN(number)),
    O.isSome
  )
    ? value
    : ""
}
