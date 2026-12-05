/**
 * The review title, run summary and message when the caller could not load the rows.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as O from "effect/Option"

import { CheckIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import type { Counts } from "../Draft/values/Counts.value.ts"
import { RegionControl } from "./RegionControls.catalog.ts"
import { useControls } from "./RegionReader.hook.ts"
import { FilterId } from "./values/FilterId.value.ts"

/**
 * Give a standalone review its page title and an embedded review a section heading.
 *
 * @category constructors
 */
export function ReviewHeading({
  title,
  titleId,
  embedded
}: {
  readonly title: string
  readonly titleId: string
  readonly embedded: boolean
}) {
  return embedded ? (
    <h2 id={titleId} className="min-w-0 truncate text-base font-semibold tracking-tight">
      {title}
    </h2>
  ) : (
    <h1 id={titleId} className="min-w-0 truncate text-xl font-semibold tracking-tight">
      {title}
    </h1>
  )
}

/**
 * Display the caller's account of the run and let the person inspect applied fixes.
 *
 * @category constructors
 */
export function ReviewRunSummary(props: {
  readonly summary: ReadonlyArray<string>
  readonly counts: Pick<Counts, "total" | "applied">
  readonly narrow: boolean
  readonly filter: FilterId
  readonly initialFilter: FilterId
  readonly chooseFilter: (next: FilterId) => void
  readonly action: React.ReactNode
}) {
  const say = useControls()
  const c = RegionControl.cases
  const { summary, counts, narrow, filter, initialFilter, chooseFilter, action } = props
  const facts = A.isReadonlyArrayNonEmpty(summary) ? summary : [say(c.Rows.make({ count: counts.total }))]
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
      <span className="min-w-0">{A.join(facts, " · ")}</span>
      {counts.applied === 0 ? null : (
        <Button
          variant="quiet"
          size={narrow ? "touch" : "xs"}
          aria-pressed={FilterId.is.Auto(filter)}
          onClick={() => chooseFilter(FilterId.is.Auto(filter) ? initialFilter : "Auto")}
        >
          <CheckIcon aria-hidden />
          {say(c.AutoFixed.make({ count: counts.applied }))}
        </Button>
      )}
      {action}
    </div>
  )
}

/**
 * Show why the rows failed to load and offer the caller's retry action when available.
 *
 * @category constructors
 */
export function ReviewLoadFailure({
  error,
  onRetry,
  narrow
}: {
  readonly error: string
  readonly onRetry: O.Option<() => void>
  readonly narrow: boolean
}) {
  const say = useControls()
  const c = RegionControl.cases
  return (
    <div className="p-4">
      <Alert variant="destructive" className="max-w-xl">
        <AlertTitle>{say(c.ReviewFailed.make({}))}</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
      {O.match(onRetry, {
        onNone: () => null,
        onSome: (onRetry) => (
          <Button variant="outline" size={narrow ? "touch" : "sm"} className="mt-3" onClick={onRetry}>
            {say(c.Retry.make({}))}
          </Button>
        )
      })}
    </div>
  )
}
