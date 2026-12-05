/**
 * Today's number filter on a slider (`data-table-slider-filter.tsx`), carried over the table's own query: a button with
 * the column's name and the range chosen, a popover with the two boxes and the slider over the column's lowest and
 * highest value, the boxes marked after half a second while they cannot be read, and Clear.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as BigDecimal from "effect/BigDecimal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { PlusCircle, XCircle } from "lucide-react"
import * as React from "react"

import * as English from "@beep/locale/English"
import { NumberOptions } from "@beep/locale/Formatters"

import { Button } from "@inventory/ui/components/button"
import { boundsDraft, oneTimer } from "@inventory/ui/components/data-table/data-table-state"
import { useDirection } from "@inventory/ui/components/direction"
import { InputGroup, InputGroupInput } from "@inventory/ui/components/input-group"
import { Label } from "@inventory/ui/components/label"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"
import { Slider } from "@inventory/ui/components/slider"

import { facetedRangeOf } from "./DataTableSliderFilter.atoms.ts"
import { facetedRange, getRangeFilterBounds, getRangeStep, getValidRangeFilterBounds } from "./RangeFilter.rules.ts"

const INVALID_RING_DELAY_MS = 500

// A bound as the boxes show it: two decimals at most.
const twoDecimals = NumberOptions.make({ maximumFractionDigits: O.some(2) })

type RangeValue = readonly [number, number]

/**
 * What {@link DataTableSliderFilter} takes.
 *
 * @category models
 */
export interface DataTableSliderFilterProps {
  readonly title: string
  /** The column's unit, said after the range and in the heading ("Qty on hand (EA)"). */
  readonly unit: O.Option<string>
  /** The column's lowest and highest value under the other filters (its facet's bounds); none when no row has one. */
  readonly bounds: O.Option<readonly [number, number]>
  /** The range chosen now. */
  readonly value: O.Option<readonly [number, number]>
  /** A new range, or none when the whole span is chosen or Clear is pressed. */
  readonly onChange: (range: O.Option<readonly [number, number]>) => void
  /**
   * Whether a number is one of the column's values (21.5 is not a whole number): a box holding one that is not is
   * marked as an unreadable box is, and gives no range. Left out, every number is.
   */
  readonly readable?: (value: number) => boolean
}

/**
 * A column's quick filter on a slider.
 *
 * @category components
 */
export const DataTableSliderFilter = ({
  title,
  unit: unitOption,
  bounds,
  value,
  onChange,
  readable = () => true
}: DataTableSliderFilterProps) => {
  const dir = useDirection()
  const id = React.useId()
  const unit = O.getOrUndefined(unitOption)

  const [facetedRangeKept, setFacetedRange] = useAtom(facetedRangeOf(id))
  const facetedRangeNow = bounds.pipe(facetedRange, O.getOrUndefined)
  const facetedRangeShown = facetedRangeKept.pipe(
    O.getOrElse(() => facetedRange(bounds)),
    O.getOrUndefined
  )
  const min = facetedRangeShown?.[0] ?? 0
  const max = facetedRangeShown?.[1] ?? 100
  const hasNoValues = facetedRangeNow === undefined
  const step = getRangeStep(min, max)

  function onOpenChange(open: boolean) {
    if (open) setFacetedRange(bounds.pipe(facetedRange, O.some))
  }

  const columnFilterValue: RangeValue | undefined = value.pipe(
    O.map(([start, end]): RangeValue => [start, end]),
    O.getOrUndefined
  )
  const range: RangeValue = columnFilterValue ?? [min, max]
  // The boxes' drafts and the ring's delay are atoms of this filter's own; the delay is cleared when it leaves.
  const [{ drafts, showInvalid }, setBounds] = useAtom(boundsDraft(id))
  const invalidTimer = useAtomValue(oneTimer(id))
  const setDrafts = (next: readonly [string | null, string | null]) =>
    setBounds((previous) => ({ ...previous, drafts: next }))
  const setShowInvalid = (next: boolean) => setBounds((previous) => ({ ...previous, showInvalid: next }))

  function onInvalidChange(isInvalid: boolean) {
    invalidTimer.cancel()
    if (!isInvalid) {
      setShowInvalid(false)
      return
    }
    if (showInvalid) return
    invalidTimer.start(() => setShowInvalid(true), INVALID_RING_DELAY_MS)
  }

  function formatValue(value: number) {
    return BigDecimal.fromNumber(value).pipe(
      O.flatMap((amount) => English.formatters.number(amount, twoDecimals)),
      O.getOrElse(() => String(value))
    )
  }

  function setRangeFilter([start = min, end = max]: readonly [number | undefined, number | undefined]) {
    onChange(start <= min && end >= max ? O.none() : O.some([start, end]))
  }

  function getInputValues(nextDrafts: readonly [string | null, string | null]): [string, string] {
    return [nextDrafts[0] ?? range[0].toString(), nextDrafts[1] ?? range[1].toString()]
  }

  const onDraftChange: {
    (value: string): (index: 0 | 1) => void
    (index: 0 | 1, value: string): void
  } = dual(2, (index: 0 | 1, value: string): void => {
    const nextDrafts: [string | null, string | null] = index === 0 ? [value, drafts[1]] : [drafts[0], value]
    setDrafts(nextDrafts)

    // An addition to today's: a number that is not one of the column's values is unreadable too.
    const nextBounds = O.filter(
      getValidRangeFilterBounds(getInputValues(nextDrafts), { bounds: [min, max] }),
      ([start, end]) => (start === undefined || readable(start)) && (end === undefined || readable(end))
    )
    O.match(nextBounds, { onNone: () => undefined, onSome: setRangeFilter })
    onInvalidChange(O.isNone(nextBounds))
  })

  function onDraftCommit() {
    if (drafts[0] === null && drafts[1] === null) return

    setRangeFilter(getRangeFilterBounds(getInputValues(drafts), { bounds: [min, max] }))
    setDrafts([null, null])
    onInvalidChange(false)
  }

  function onInputsBlur(event: React.FocusEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return
    onDraftCommit()
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") onDraftCommit()
  }

  function onSliderValueChange(value: ReadonlyArray<number>) {
    const [start, end] = value
    if (value.length === 2 && start !== undefined && end !== undefined) {
      setDrafts([null, null])
      onInvalidChange(false)
      setRangeFilter([start, end])
    }
  }

  function onReset(event: React.MouseEvent) {
    event.stopPropagation()
    setDrafts([null, null])
    onInvalidChange(false)
    onChange(O.none())
  }

  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="max-w-full shrink"
          disabled={hasNoValues && columnFilterValue === undefined}
        >
          {columnFilterValue !== undefined ? (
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
          {columnFilterValue !== undefined ? (
            <>
              <Separator orientation="vertical" className="mx-0.5 data-vertical:h-4 data-vertical:self-center" />
              <bdi className="truncate">
                {formatValue(columnFilterValue[0])} - {formatValue(columnFilterValue[1])}
                {unit !== undefined && Str.isNonEmpty(unit) ? ` ${unit}` : ""}
              </bdi>
            </>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={`${title} filter`} dir={dir} align="start" className="flex w-auto flex-col gap-4">
        <div className="flex flex-col gap-3">
          <p className="leading-none font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
            {title}
            {unit !== undefined && Str.isNonEmpty(unit) ? ` (${unit})` : ""}
          </p>
          <div className="flex items-center gap-4" onBlur={onInputsBlur}>
            <Label htmlFor={`${id}-from`} className="sr-only">
              From
            </Label>
            <InputGroup className="w-24">
              <InputGroupInput
                id={`${id}-from`}
                type="number"
                aria-valuemin={min}
                aria-valuemax={max}
                aria-invalid={(showInvalid && drafts[0] !== null) || undefined}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder={min.toString()}
                min={min}
                max={max}
                value={drafts[0] ?? range[0].toString()}
                onChange={(event) => onDraftChange(0, event.target.value)}
                onKeyDown={onInputKeyDown}
              />
            </InputGroup>
            <Label htmlFor={`${id}-to`} className="sr-only">
              to
            </Label>
            <InputGroup className="w-24">
              <InputGroupInput
                id={`${id}-to`}
                type="number"
                aria-valuemin={min}
                aria-valuemax={max}
                aria-invalid={(showInvalid && drafts[1] !== null) || undefined}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder={max.toString()}
                min={min}
                max={max}
                value={drafts[1] ?? range[1].toString()}
                onChange={(event) => onDraftChange(1, event.target.value)}
                onKeyDown={onInputKeyDown}
              />
            </InputGroup>
          </div>
          <Label htmlFor={`${id}-slider`} className="sr-only">
            {title} slider
          </Label>
          <Slider
            id={`${id}-slider`}
            min={min}
            max={max}
            step={step}
            value={[range[0], range[1]]}
            onValueChange={onSliderValueChange}
          />
        </div>
        <Button aria-label={`Clear ${title} filter`} variant="outline" onClick={onReset}>
          Clear
        </Button>
      </PopoverContent>
    </Popover>
  )
}
