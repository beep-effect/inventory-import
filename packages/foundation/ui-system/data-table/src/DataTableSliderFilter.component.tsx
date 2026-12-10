/**
 * Today's number filter on a slider (`data-table-slider-filter.tsx`), carried over the table's own query: a button with
 * the column's name and the range chosen, a popover with the two boxes and the slider over the column's lowest and
 * highest value, the boxes marked after half a second while they cannot be read, and Clear.
 *
 * @packageDocumentation
 */

import { useAtom } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PlusCircle, XCircle } from "lucide-react"
import * as React from "react"

import type { LocaleTag } from "@beep/locale/LocaleTag"

import { Button } from "@inventory/ui/components/button"
import { useDirection } from "@inventory/ui/components/direction"
import { InputGroup, InputGroupInput } from "@inventory/ui/components/input-group"
import { Label } from "@inventory/ui/components/label"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"
import { Slider } from "@inventory/ui/components/slider"

import type { RangeBoxes } from "./BoundsDraft.hook.ts"
import { useBoundsDraft } from "./BoundsDraft.hook.ts"
import { facetedRangeOf } from "./DataTableSliderFilter.atoms.ts"
import {
  boundText,
  boxText,
  chosenRange,
  getRangeFilterBounds,
  getRangeStep,
  getValidRangeFilterBounds,
  sliderSpan
} from "./RangeFilter.rules.ts"
import { RangeBoxText } from "./values/BoundsDraft.value.ts"
import { KeptBounds } from "./values/KeptBounds.value.ts"

// The slider's two ends, as it hands them over.
const readSliderEnds = S.decodeUnknownOption(S.Tuple([S.Finite, S.Finite]))

// A box is marked unreadable once the delay has passed, and only while it holds typed text.
const invalidMark: {
  (box: RangeBoxText): (showInvalid: boolean) => true | undefined
  (showInvalid: boolean, box: RangeBoxText): true | undefined
} = dual(
  2,
  (showInvalid: boolean, box: RangeBoxText): true | undefined =>
    (showInvalid && RangeBoxText.guards.Typed(box)) || undefined
)

// Whether no typed end is a number the column does not hold; an end left empty is readable.
const readableEnds =
  (readable: (value: number) => boolean) =>
  (ends: readonly [O.Option<number>, O.Option<number>]): boolean =>
    !A.some(
      ends,
      O.exists((bound) => !readable(bound))
    )

interface RangeBoxProps {
  readonly id: string
  readonly label: string
  readonly min: number
  readonly max: number
  readonly placeholder: number
  readonly invalid: true | undefined
  readonly value: string
  readonly onChange: (text: string) => void
  readonly onEnter: () => void
}

// One end's box, its label read to a screen reader only; Enter commits what the boxes hold.
const RangeBox = (props: RangeBoxProps) => (
  <>
    <Label htmlFor={props.id} className="sr-only">
      {props.label}
    </Label>
    <InputGroup className="w-24">
      <InputGroupInput
        id={props.id}
        type="number"
        aria-valuemin={props.min}
        aria-valuemax={props.max}
        aria-invalid={props.invalid}
        inputMode="numeric"
        pattern="[0-9]*"
        placeholder={props.placeholder.toString()}
        min={props.min}
        max={props.max}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") props.onEnter()
        }}
      />
    </InputGroup>
  </>
)

/**
 * What {@link DataTableSliderFilter} takes.
 *
 * @category models
 */
export interface DataTableSliderFilterProps {
  readonly title: string
  /** The reader's language as an Intl locale: the bounds read in its words. */
  readonly locale: LocaleTag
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
  locale,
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
  const { draft, typing, typeInto, settle, onInvalidChange } = useBoundsDraft(id)

  function formatValue(amount: number) {
    return boundText(amount, locale)
  }

  function setRangeFilter(ends: readonly [O.Option<number>, O.Option<number>]) {
    onChange(chosenRange(ends, [min, max]))
  }

  const inputValuesOf = (boxes: RangeBoxes): [string, string] => [
    boxText(boxes.start, heldText(0)),
    boxText(boxes.end, heldText(1))
  ]

  const onDraftChange: {
    (text: string): (index: 0 | 1) => void
    (index: 0 | 1, text: string): void
  } = dual(2, (index: 0 | 1, text: string): void => {
    // An addition to today's: a number that is not one of the column's values is unreadable too.
    const nextBounds = O.filter(
      getValidRangeFilterBounds(inputValuesOf(typeInto({ index, text })), { bounds: [min, max] }),
      readableEnds(readable)
    )
    O.match(nextBounds, { onNone: () => undefined, onSome: setRangeFilter })
    onInvalidChange(O.isNone(nextBounds))
  })

  function onDraftCommit() {
    if (!typing) return

    setRangeFilter(getRangeFilterBounds(inputValuesOf(draft), { bounds: [min, max] }))
    settle()
  }

  function onInputsBlur(event: React.FocusEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return
    onDraftCommit()
  }

  function onSliderValueChange(next: ReadonlyArray<number>) {
    O.match(readSliderEnds(next), {
      onNone: () => undefined,
      onSome: ([start, end]) => {
        settle()
        setRangeFilter([O.some(start), O.some(end)])
      }
    })
  }

  function onReset(event: React.MouseEvent) {
    event.stopPropagation()
    settle()
    onChange(O.none())
  }

  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="max-w-full shrink" disabled={hasNoValues && O.isNone(value)}>
          {O.match(value, {
            onNone: () => <PlusCircle />,
            onSome: () => (
              <span
                aria-hidden="true"
                className="rounded-sm opacity-70 transition-opacity hover:opacity-100"
                onClick={onReset}
              >
                <XCircle />
              </span>
            )
          })}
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
            <RangeBox
              id={`${id}-from`}
              label="From"
              min={min}
              max={max}
              placeholder={min}
              invalid={invalidMark(draft.showInvalid, draft.start)}
              value={boxText(draft.start, heldText(0))}
              onChange={(text) => onDraftChange(0, text)}
              onEnter={onDraftCommit}
            />
            <RangeBox
              id={`${id}-to`}
              label="to"
              min={min}
              max={max}
              placeholder={max}
              invalid={invalidMark(draft.showInvalid, draft.end)}
              value={boxText(draft.end, heldText(1))}
              onChange={(text) => onDraftChange(1, text)}
              onEnter={onDraftCommit}
            />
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
