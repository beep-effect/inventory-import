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
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PlusCircle, XCircle } from "lucide-react"
import * as React from "react"

import * as English from "@beep/locale/English"
import { NumberOptions } from "@beep/locale/Formatters"

import { Button } from "@inventory/ui/components/button"
import { oneTimer } from "@inventory/ui/components/data-table/data-table-state"
import { useDirection } from "@inventory/ui/components/direction"
import { InputGroup, InputGroupInput } from "@inventory/ui/components/input-group"
import { Label } from "@inventory/ui/components/label"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"
import { Slider } from "@inventory/ui/components/slider"

import { boundsDraftOf, facetedRangeOf } from "./DataTableSliderFilter.atoms.ts"
import {
  boxText,
  chosenRange,
  getRangeFilterBounds,
  getRangeStep,
  getValidRangeFilterBounds,
  sliderSpan
} from "./RangeFilter.rules.ts"
import type { Says } from "./Said.rules.ts"
import { saidOf } from "./Said.rules.ts"
import { BoundsDraft, RangeBoxText } from "./values/BoundsDraft.value.ts"
import { KeptBounds } from "./values/KeptBounds.value.ts"

const INVALID_RING_DELAY_MS = 500

// A bound as the boxes show it: two decimals at most.
const twoDecimals = NumberOptions.make({ maximumFractionDigits: O.some(2) })

// A bound in words with two decimals at most, else as written.
const inTwoDecimals: Says = {
  words: O.some((value) =>
    P.isNumber(value)
      ? BigDecimal.fromNumber(value).pipe(O.flatMap((amount) => English.formatters.number(amount, twoDecimals)))
      : O.none()
  )
}

// The slider's two ends, as it hands them over.
const readSliderEnds = S.decodeUnknownOption(S.Tuple([S.Finite, S.Finite]))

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
 * @category constructors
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
  // The unit said after the range and in the heading, where the column has one.
  const unit = O.filter(unitOption, Str.isNonEmpty)

  const [kept, setFacetedRange] = useAtom(facetedRangeOf(id))
  const hasNoValues = O.isNone(bounds)
  // The span the slider is drawn over: the bounds kept when it last opened, and until it first opens those of now.
  const [min, max] = sliderSpan(
    KeptBounds.match(kept, { Unopened: () => bounds, Opened: ({ bounds: atOpening }) => atOpening })
  )
  const step = getRangeStep(min, max)

  function onOpenChange(open: boolean) {
    if (open) setFacetedRange(KeptBounds.cases.Opened.make({ bounds }))
  }

  // Each end as the boxes show it while none is typed: the range chosen, else the whole span.
  const heldText = (index: 0 | 1): string =>
    O.match(value, { onNone: () => String(index === 0 ? min : max), onSome: (range) => String(range[index]) })
  // The boxes' drafts and the ring's delay are atoms of this filter's own; the delay is cleared when it leaves.
  const [draft, setDraft] = useAtom(boundsDraftOf(id))
  const invalidTimer = useAtomValue(oneTimer(id))
  const setBoxes: {
    (end: RangeBoxText): (start: RangeBoxText) => void
    (start: RangeBoxText, end: RangeBoxText): void
  } = dual(2, (start: RangeBoxText, end: RangeBoxText): void =>
    setDraft((previous) => BoundsDraft.make({ start, end, showInvalid: previous.showInvalid }))
  )
  const setShowInvalid = (next: boolean) =>
    setDraft((previous) => BoundsDraft.make({ start: previous.start, end: previous.end, showInvalid: next }))
  const settled = RangeBoxText.cases.Settled.make({})

  function onInvalidChange(isInvalid: boolean) {
    invalidTimer.cancel()
    if (!isInvalid) {
      setShowInvalid(false)
      return
    }
    if (draft.showInvalid) return
    invalidTimer.start(() => setShowInvalid(true), INVALID_RING_DELAY_MS)
  }

  function formatValue(amount: number) {
    return saidOf(inTwoDecimals, amount).text
  }

  function setRangeFilter(ends: readonly [O.Option<number>, O.Option<number>]) {
    onChange(chosenRange(ends, [min, max]))
  }

  const getInputValues: {
    (end: RangeBoxText): (start: RangeBoxText) => [string, string]
    (start: RangeBoxText, end: RangeBoxText): [string, string]
  } = dual(2, (start: RangeBoxText, end: RangeBoxText): [string, string] => [
    boxText(start, heldText(0)),
    boxText(end, heldText(1))
  ])

  const onDraftChange: {
    (text: string): (index: 0 | 1) => void
    (index: 0 | 1, text: string): void
  } = dual(2, (index: 0 | 1, text: string): void => {
    const typed = RangeBoxText.cases.Typed.make({ text })
    const [start, end] = index === 0 ? [typed, draft.end] : [draft.start, typed]
    setBoxes(start, end)

    // An addition to today's: a number that is not one of the column's values is unreadable too.
    const nextBounds = O.filter(
      getValidRangeFilterBounds(getInputValues(start, end), { bounds: [min, max] }),
      ([from, to]) => !O.exists(from, (bound) => !readable(bound)) && !O.exists(to, (bound) => !readable(bound))
    )
    O.match(nextBounds, { onNone: () => undefined, onSome: setRangeFilter })
    onInvalidChange(O.isNone(nextBounds))
  })

  function onDraftCommit() {
    if (RangeBoxText.guards.Settled(draft.start) && RangeBoxText.guards.Settled(draft.end)) return

    setRangeFilter(getRangeFilterBounds(getInputValues(draft.start, draft.end), { bounds: [min, max] }))
    setBoxes(settled, settled)
    onInvalidChange(false)
  }

  function onInputsBlur(event: React.FocusEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return
    onDraftCommit()
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") onDraftCommit()
  }

  function onSliderValueChange(next: ReadonlyArray<number>) {
    O.match(readSliderEnds(next), {
      onNone: () => undefined,
      onSome: ([start, end]) => {
        setBoxes(settled, settled)
        onInvalidChange(false)
        setRangeFilter([O.some(start), O.some(end)])
      }
    })
  }

  function onReset(event: React.MouseEvent) {
    event.stopPropagation()
    setBoxes(settled, settled)
    onInvalidChange(false)
    onChange(O.none())
  }

  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="max-w-full shrink" disabled={hasNoValues && O.isNone(value)}>
          {O.isSome(value) ? (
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
          {O.match(value, {
            onNone: () => null,
            onSome: ([start, end]) => (
              <>
                <Separator orientation="vertical" className="mx-0.5 data-vertical:h-4 data-vertical:self-center" />
                <bdi className="truncate">
                  {formatValue(start)} - {formatValue(end)}
                  {O.match(unit, { onNone: () => "", onSome: (said) => ` ${said}` })}
                </bdi>
              </>
            )
          })}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={`${title} filter`}
        dir={dir}
        align="start"
        size="stack"
        className="flex w-auto flex-col"
      >
        <div className="flex flex-col gap-3">
          <p className="leading-none font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
            {title}
            {O.match(unit, { onNone: () => "", onSome: (said) => ` (${said})` })}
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
                aria-invalid={(draft.showInvalid && RangeBoxText.guards.Typed(draft.start)) || undefined}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder={min.toString()}
                min={min}
                max={max}
                value={boxText(draft.start, heldText(0))}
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
                aria-invalid={(draft.showInvalid && RangeBoxText.guards.Typed(draft.end)) || undefined}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder={max.toString()}
                min={min}
                max={max}
                value={boxText(draft.end, heldText(1))}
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
            value={O.match(value, { onNone: () => [min, max], onSome: ([start, end]) => [start, end] })}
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
