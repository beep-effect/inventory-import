/**
 * The row views available in the review grid and the actions offered when the selected view is empty.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Button } from "@inventory/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@inventory/ui/components/empty"
import { Toggle, ToggleGroup } from "@inventory/ui/components/toggle"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"

import type { Counts } from "../Draft/values/Counts.value.ts"
import { RegionControl, regionControls } from "./RegionControls.catalog.ts"
import { useControls, useRegionReader } from "./RegionReader.hook.ts"
import { FilterId } from "./values/FilterId.value.ts"
import type { ReviewWords } from "./values/ReviewWords.value.ts"

type ViewSelection = {
  readonly filter: FilterId
  readonly counts: Pick<Counts, "needs" | "cannot" | "ready" | "out" | "stored" | "total">
  readonly words: ReviewWords
}

const visibleTabs = ({ filter, counts, words }: ViewSelection) => {
  const tabs = [
    { id: "Needs", label: words.needs, n: counts.needs, always: true },
    { id: "Cannot", label: words.cannot, n: counts.cannot, always: false },
    { id: "Ready", label: words.ready, n: counts.ready, always: true },
    { id: "Out", label: words.out, n: counts.out, always: false },
    { id: "Stored", label: words.stored, n: counts.stored, always: false },
    { id: "All", label: words.all, n: counts.total, always: true }
  ] as const
  return A.filter(tabs, (tab) => tab.always || tab.n > 0 || tab.id === filter)
}

type ReviewFiltersTabsProps = ViewSelection & {
  readonly narrow: boolean
  readonly chooseFilter: (next: FilterId) => void
}

/**
 * Choose which rows the grid shows. A selected view stays available when its count reaches zero.
 *
 * @category constructors
 */
export function ReviewFiltersTabs(props: ReviewFiltersTabsProps) {
  const { filter, narrow, chooseFilter } = props
  const reader = useRegionReader()
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  return (
    // Pressing the view on screen again keeps it: the grid always shows one view.
    <ToggleGroup
      deselectable={false}
      variant="outline"
      size={narrow ? "lg" : "sm"}
      aria-label={say(c.ShowRows.make({}))}
      value={FilterId.is.Auto(filter) ? [] : [filter]}
      onValueChange={(next) => {
        const chosen = A.head(next)
        if (O.isSome(chosen) && S.is(FilterId)(chosen.value)) chooseFilter(chosen.value)
      }}
      // On a phone the tabs stand apart and wrap onto a second line: every one is on screen, none past its edge.
      {...(narrow ? { spacing: 1, className: "w-full flex-wrap" } : {})}
    >
      {A.map(visibleTabs(props), (entry) =>
        narrow ? (
          // On a phone the count goes under its words. A tab is never narrower than its words ("Needs a decision"
          // is read whole); the tabs of a line share its width.
          <Toggle key={entry.id} value={entry.id} className="h-11 min-w-fit flex-1">
            <span className="flex flex-col items-center">
              <span className="leading-4 whitespace-nowrap">{entry.label}</span>
              <span className="text-xs leading-4 text-muted-foreground tabular-nums">
                {reader.formatters.count(entry.n)}
              </span>
            </span>
          </Toggle>
        ) : (
          <Toggle key={entry.id} value={entry.id}>
            {entry.label}
            <span className="text-muted-foreground tabular-nums">{reader.formatters.count(entry.n)}</span>
          </Toggle>
        )
      )}
    </ToggleGroup>
  )
}

type ReviewFiltersEmptyProps = {
  readonly hasRows: boolean
  readonly filter: FilterId
  readonly search: string
  readonly counts: Pick<Counts, "needs" | "total">
  readonly activeLabel: O.Option<string>
  readonly noun: string
  readonly emptyAction: React.ReactNode
  readonly next: () => void
  readonly showAll: () => void
}

const emptyFilter = (props: ReviewFiltersEmptyProps) => {
  const c = RegionControl.cases
  const all = { action: c.All.make({ count: props.counts.total }), onClick: props.showAll }
  if (!FilterId.is.Needs(props.filter) || Str.isNonEmpty(props.search))
    return { ...all, message: c.NoRows.make({ noun: props.noun }) }
  if (props.counts.needs === 0) return { ...all, message: c.Decided.make({}) }
  const message = O.match(props.activeLabel, {
    onNone: () => c.Decided.make({}),
    onSome: (label) => c.NoneUnder.make({ label })
  })
  return { message, action: c.Next.make({}), onClick: props.next }
}

/**
 * Show the caller's next step for an empty file, or a way to reach the remaining rows from an empty view.
 *
 * @category constructors
 */
export function ReviewFiltersEmpty(props: ReviewFiltersEmptyProps) {
  const say = useControls()
  const c = RegionControl.cases
  if (!props.hasRows)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{say(c.Empty.make({}))}</EmptyTitle>
          <EmptyDescription>{say(c.EmptyNote.make({}))}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>{props.emptyAction}</EmptyContent>
      </Empty>
    )

  const { message, action, onClick } = emptyFilter(props)
  return (
    <span className="inline-flex items-center gap-1">
      {say(message)}
      <Button variant="link" size="sm" onClick={onClick}>
        {say(action)}
      </Button>
    </span>
  )
}

type ReviewFiltersNextDecisionProps = {
  readonly readOnly: boolean
  readonly loading: boolean
  readonly remaining: number
  readonly filter: FilterId
  readonly chooseFilter: (next: FilterId) => void
  readonly next: () => void
}

/**
 * Show the remaining decisions and advance focus after the grid switches to them.
 *
 * @category constructors
 */
export function ReviewFiltersNextDecision(props: ReviewFiltersNextDecisionProps) {
  const say = useControls()
  const c = RegionControl.cases
  const { readOnly, loading, remaining, filter, chooseFilter, next } = props
  if (readOnly || loading || remaining === 0) return null
  return (
    <>
      <span className="flex-none text-muted-foreground tabular-nums">
        {/* Rows, as the tab counts them: a group of the same fix settles several in one press. */}
        {say(c.Remaining.make({ count: remaining }))}
      </span>
      <Tooltip type="description">
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="xs"
              className="flex-none"
              onClick={() => {
                if (!FilterId.is.Needs(filter)) chooseFilter("Needs")
                requestAnimationFrame(() => next())
              }}
            />
          }
        >
          {say(c.Next.make({}))}
        </TooltipTrigger>
        <TooltipContent>{say(c.DecisionKeys.make({}))}</TooltipContent>
      </Tooltip>
    </>
  )
}
