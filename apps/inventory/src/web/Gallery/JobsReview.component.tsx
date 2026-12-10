/**
 * The review gallery's example of jobs with questions on their lines.
 * The one thing a reader must not break: switching views keeps the region's decisions and undo history.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import * as English from "@beep/locale/English"

import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import type { JobReview } from "@inventory/review/fixtures/jobs"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Button } from "@inventory/ui/components/button"
import { RecordsTable } from "@inventory/ui/components/data-table/data-table-records"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@inventory/ui/components/item"
import { toast } from "@inventory/ui/components/toast"
import { Toggle, ToggleGroup } from "@inventory/ui/components/toggle"

import {
  jobLineColumns,
  jobLineKinds,
  jobQuestionRows,
  jobReviews,
  jobState,
  jobsFilter,
  jobsLeftOut,
  jobsView,
  leaveJobAction,
  lineRecheck,
  questionLabels
} from "./JobsReview.atoms.ts"
import { jobs, pageWords } from "./JobsReview.data.ts"
import { JobStatus, statusLabel, statusTone } from "./JobsReview.rules.ts"
import { jobColumns } from "./JobsTable.rules.ts"
import { JobFilter } from "./values/JobFilter.value.ts"
import { JobView } from "./values/JobView.value.ts"

/** How many jobs stand in each status. */
type Tally = { readonly ready: number; readonly waiting: number; readonly out: number }

/** The job filters offered: Left out only while a job is left out or that filter is chosen. */
const jobFilters = ({
  tally,
  filter,
  total
}: {
  readonly tally: Tally
  readonly filter: JobFilter
  readonly total: number
}): ReadonlyArray<{ readonly id: JobFilter; readonly label: string; readonly n: number }> => [
  { id: "Waiting", label: pageWords.needs, n: tally.waiting },
  { id: "Ready", label: pageWords.ready, n: tally.ready },
  ...(tally.out > 0 || JobFilter.is.Out(filter) ? [{ id: "Out" as const, label: pageWords.out, n: tally.out }] : []),
  { id: "All", label: pageWords.all, n: total }
]

/** The page's count line: every job ready, or how many will not be imported and why, then the lines. */
const jobsSummary = ({
  tally,
  total,
  lines
}: {
  readonly tally: Tally
  readonly total: number
  readonly lines: string
}): string => {
  const held = tally.waiting + tally.out
  if (held === 0) return `All ${total} jobs ready · ${lines}`
  const parts = [
    ...(tally.waiting > 0 ? [`${tally.waiting} waiting on you`] : []),
    ...(tally.out > 0 ? [`${tally.out} left out`] : [])
  ]
  return `${tally.ready} jobs ready, ${held} won't be imported (${A.join(parts, ", ")}) · ${lines}`
}

/** The jobs shown, and what Answer and Bring back do. */
type JobsListProps = {
  readonly shown: ReadonlyArray<JobReview>
  readonly onAnswer: () => void
  readonly onBringBack: (code: string) => void
}

/** A phone gets a list, not the table scrolled sideways: each job with its status, its reason and its answer. */
function JobsList({ shown, onAnswer, onBringBack }: JobsListProps) {
  return (
    <div role="region" aria-label="Jobs in jobs.csv" className="min-h-0 flex-1 overflow-y-auto border-y">
      <ItemGroup>
        {A.map(shown, (review) => (
          <Item key={review.job.code} size="sm" data-row-id={review.job.code}>
            <ItemContent className="min-w-0">
              <ItemTitle>
                <span className="font-mono">{review.job.code}</span> {review.job.making}
              </ItemTitle>
              <ItemDescription>{review.reason}</ItemDescription>
            </ItemContent>
            <ItemActions className="flex-col items-end">
              <StatusPill tone={statusTone(review.status)}>{statusLabel(review.status)}</StatusPill>
              {JobStatus.match(review.status, {
                Waiting: () => (
                  <Button variant="outline" size="touch" onClick={onAnswer}>
                    Answer {review.waiting}
                    <span className="sr-only"> for {review.job.code}</span>
                  </Button>
                ),
                Out: () => (
                  <Button variant="ghost" size="touch" onClick={() => onBringBack(review.job.code)}>
                    Bring back<span className="sr-only"> {review.job.code}</span>
                  </Button>
                ),
                Ready: () => null
              })}
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
    </div>
  )
}

/**
 * Each job shows how many lines are ready and what still needs a decision. The Questions view embeds its line
 * review, with a way to leave the whole job out from any question. Returning to it keeps the decisions and undo history.
 *
 * @category programs
 */
export function JobsReview() {
  const narrow = useAtomValue(isNarrow)
  const [view, setView] = useAtom(jobsView)
  const [filter, setFilter] = useAtom(jobsFilter)
  const [, setLeftOut] = useAtom(jobsLeftOut)
  const reviews = useAtomValue(jobReviews)

  const counted = (status: JobReview["status"]) => A.countBy(reviews, (review) => review.status === status)
  const tally = { ready: counted("Ready"), waiting: counted("Waiting"), out: counted("Out") }
  const questions = A.reduce(reviews, 0, (total, review) => total + review.waiting)
  const linesIn = A.reduce(reviews, 0, (total, review) => total + review.importing)
  const linesAll = A.reduce(jobs, 0, (total, job) => total + job.lines.length)
  const shown = JobFilter.is.All(filter) ? reviews : A.filter(reviews, (review) => review.status === filter)
  const filters = jobFilters({ tally, filter, total: reviews.length })
  const held = tally.waiting + tally.out

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 flex-none items-center gap-3 px-4 sm:px-9">
        <h1 className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight">Review jobs.csv</h1>
      </div>
      {/* The views and the job filters share one row on a desk, so the table keeps the height; a phone stacks them. */}
      <div
        className={
          narrow
            ? "flex flex-none flex-col items-start gap-2 px-4 pb-2"
            : "flex h-11 flex-none items-center gap-3 px-4 pb-1 sm:px-9"
        }
      >
        <ToggleGroup
          variant="outline"
          size="sm"
          aria-label="View"
          value={[view]}
          deselectable={false}
          onValueChange={(next) => {
            const chosen = A.head(next)
            if (O.isSome(chosen) && JobView.is(chosen.value)) setView(chosen.value)
          }}
        >
          <Toggle value="Jobs">
            Jobs <span className="text-muted-foreground tabular-nums">{English.formatters.count(reviews.length)}</span>
          </Toggle>
          <Toggle value="Questions">
            Questions <span className="text-muted-foreground tabular-nums">{English.formatters.count(questions)}</span>
          </Toggle>
        </ToggleGroup>
        {JobView.is.Jobs(view) ? (
          <ToggleGroup
            variant="outline"
            size="sm"
            aria-label="Show jobs"
            value={[filter]}
            deselectable={false}
            onValueChange={(next) => {
              const chosen = A.head(next)
              if (O.isSome(chosen) && JobFilter.is(chosen.value)) setFilter(chosen.value)
            }}
          >
            {A.map(filters, (entry) => (
              <Toggle key={entry.id} value={entry.id}>
                {entry.label}{" "}
                <span className="text-muted-foreground tabular-nums">{English.formatters.count(entry.n)}</span>
              </Toggle>
            ))}
          </ToggleGroup>
        ) : null}
      </div>

      {JobView.match(view, {
        Jobs: () =>
          narrow ? (
            <JobsList
              shown={shown}
              onAnswer={() => setView("Questions")}
              onBringBack={(code) => setLeftOut((before) => A.filter(before, (at) => at !== code))}
            />
          ) : (
            <RecordsTable
              key={filter}
              caption={O.match(
                A.findFirst(filters, (entry) => entry.id === filter),
                {
                  onNone: () => "Jobs in jobs.csv: All",
                  onSome: (entry) => `Jobs in jobs.csv: ${entry.label}`
                }
              )}
              columns={jobColumns({
                onAnswer: () => setView("Questions"),
                onLeaveOut: (code) =>
                  setLeftOut((before) =>
                    A.append(
                      A.filter(before, (at) => at !== code),
                      code
                    )
                  ),
                onBringBack: (code) => setLeftOut((before) => A.filter(before, (at) => at !== code))
              })}
              rows={shown}
              rowKey={(review) => review.job.code}
              empty={
                <>
                  No job here.{" "}
                  <Button variant="link" size="sm" onClick={() => setFilter("All")}>
                    Show all {reviews.length}
                  </Button>
                </>
              }
            />
          ),
        Questions: () => (
          <div className="min-h-0 flex-1">
            <ReviewRegion
              mode={RegionMode.Embedded()}
              title="Lines waiting on you"
              noun={["line", "lines"]}
              columns={jobLineColumns}
              rows={jobQuestionRows}
              decisions={jobState}
              keepState={jobState}
              problemKinds={jobLineKinds}
              summary={[]}
              recheck={lineRecheck}
              words={questionLabels}
              rowAction={leaveJobAction}
            />
          </div>
        )
      })}

      {/* The page counts, not the region: every number here comes from the page's own review of the jobs. */}
      <div className="flex h-16 flex-none items-center gap-2 border-t px-4 sm:px-9">
        <p role="status" className="min-w-0 flex-1 truncate text-sm text-muted-foreground tabular-nums">
          {jobsSummary({ tally, total: reviews.length, lines: `${linesIn} of ${linesAll} lines` })}
        </p>
        <Button
          variant={tally.waiting > 0 ? "outline" : "default"}
          className="flex-none"
          disabled={tally.ready === 0}
          onClick={() => toast(`Would import ${tally.ready} jobs and ${linesIn} lines`)}
        >
          {held === 0 ? `Import ${tally.ready} jobs` : `Import ${tally.ready}, skip ${held}`}
        </Button>
      </div>
    </div>
  )
}
