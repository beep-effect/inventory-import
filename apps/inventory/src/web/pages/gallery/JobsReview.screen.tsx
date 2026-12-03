/**
 * The review gallery's example of jobs with questions on their lines.
 * The one thing a reader must not break: switching views keeps the region's decisions and undo history.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { toast } from "sonner"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { restored, saved } from "@inventory/review/Draft/DraftStart.rules"
import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import {
  JobReview,
  lineColumns,
  lineKinds,
  makeJobs,
  questionRows,
  recheckLine,
  reviewJobs
} from "@inventory/review/fixtures/jobs"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Button } from "@inventory/ui/components/button"
import type { RecordColumn } from "@inventory/ui/components/data-table/data-table-records"
import { RecordsTable } from "@inventory/ui/components/data-table/data-table-records"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@inventory/ui/components/item"
import { ToggleGroup, ToggleGroupItem } from "@inventory/ui/components/toggle-group"

/** The two views of the jobs page: the jobs themselves, or the questions they wait on. */
const View = LiteralKit(["Jobs", "Questions"]).annotate({
  description: "The two views of the jobs page: the jobs, or the questions they wait on"
})
type View = typeof View.Type
/** Which jobs the list shows. */
const JobFilter = LiteralKit(["Waiting", "Ready", "Out", "All"]).annotate({
  description: "Which jobs the list shows: one status, or all of them"
})
type JobFilter = typeof JobFilter.Type
/** Where a job stands after its lines are reviewed: the fixture's own kit. */
const JobStatus = JobReview.fields.status

const jobs = makeJobs()
const whole = new Intl.NumberFormat("en-US")
// The page's words, once: its own tabs and pills and the region's tabs say these (`words` on the region).
const pageWords = { needs: "Waiting on you", ready: "Ready", out: "Left out", all: "All" } as const
const statusWords = JobStatus.match({
  Ready: () => pageWords.ready,
  Waiting: () => pageWords.needs,
  Out: () => pageWords.out
})
const statusTone = JobStatus.match({
  Ready: () => "Info" as const,
  Waiting: () => "Warning" as const,
  Out: () => "Neutral" as const
})

/** Which view is open, which jobs it lists, the region's decisions and the jobs left out. */
const jobsView = Atom.make<View>("Jobs")
const jobsFilter = Atom.make<JobFilter>("Waiting")
// The region's decisions with their undo: the region hands them here after every press, and they outlive the region, so switching
// views and coming back finds every answer and "Undo last step" where they were.
const jobState = Atom.make(restored({}))
const jobDecisions = Atom.map(jobState, saved)
const lineColumnsAtom = Atom.make(lineColumns)
const lineRecheck = Atom.make(O.some(recheckLine))
const jobsLeftOut = Atom.make<ReadonlyArray<string>>([])

/** Every job as it stands after the decisions and the jobs left out. */
const jobReviews = Atom.readable((get) => reviewJobs({ jobs, decisions: get(jobDecisions), leftOut: get(jobsLeftOut) }))

/** The questions on the lines of the jobs still in. */
const jobQuestionRows = Atom.map(jobsLeftOut, (leftOut) => questionRows(jobs, leftOut))

/** A job question keeps the fixture's complete row and requires the parent job named by its cells. */
const JobQuestion = ReviewRow.mapFields((fields) => ({
  ...fields,
  cells: S.StructWithRest(
    S.Struct({ job: S.String.annotateKey({ description: "Parent job whose lines are left out together" }) }),
    [S.Record(S.String, S.String)]
  ).annotateKey({ description: "Reviewed cells with the parent job required; other columns remain open" })
})).annotate({ description: "A review question belonging to one parent job" })
const readJobQuestion = S.decodeUnknownOption(S.toType(JobQuestion))

/** "Leave job … out" on every question's row, as the atom the region takes its rows' own answer from. */
const leaveJobAction = Atom.readable((get) =>
  O.some((row: ReviewRow) =>
    O.map(readJobQuestion(row), (question) => ({
      label: `Leave job ${question.cells.job} out`,
      onSelect: () =>
        get.registry.update(jobsLeftOut, (before) =>
          A.append(
            A.filter(before, (at) => at !== question.cells.job),
            question.cells.job
          )
        )
    }))
  )
)
const jobLineKinds = Atom.make(lineKinds)
// A line's own "Ready" is an answered question: the job it belongs to is what is Ready.
const lineWords = Atom.make({ needs: pageWords.needs, ready: "Answered", out: pageWords.out })

/**
 * Records with a parent, the way `docs/review-table.md` says to build them: the page's own table of jobs (each with
 * what it becomes and why, on one line, in the app's data table) holds the counts and the import button; the
 * questions on their lines are an
 * embedded `ReviewRegion` in a second view, with picks that have no default, a labelled group, and "Leave job … out"
 * on every row. Switching views unmounts the region; its decisions and its undo are the page's atom, so they come back.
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
  const filters: ReadonlyArray<{ readonly id: JobFilter; readonly label: string; readonly n: number }> = [
    { id: "Waiting", label: pageWords.needs, n: tally.waiting },
    { id: "Ready", label: pageWords.ready, n: tally.ready },
    ...(tally.out > 0 || JobFilter.is.Out(filter) ? [{ id: "Out" as const, label: pageWords.out, n: tally.out }] : []),
    { id: "All", label: pageWords.all, n: reviews.length }
  ]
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
          type="single"
          variant="outline"
          size="sm"
          aria-label="View"
          value={view}
          onValueChange={(next) => {
            if (S.is(View)(next)) setView(next)
          }}
        >
          <ToggleGroupItem value="Jobs">
            Jobs <span className="text-muted-foreground tabular-nums">{whole.format(reviews.length)}</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="Questions">
            Questions <span className="text-muted-foreground tabular-nums">{whole.format(questions)}</span>
          </ToggleGroupItem>
        </ToggleGroup>
        {View.is.Jobs(view) ? (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Show jobs"
            value={filter}
            onValueChange={(next) => {
              if (S.is(JobFilter)(next)) setFilter(next)
            }}
          >
            {A.map(filters, (entry) => (
              <ToggleGroupItem key={entry.id} value={entry.id}>
                {entry.label} <span className="text-muted-foreground tabular-nums">{whole.format(entry.n)}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
      </div>

      {View.match(view, {
        Jobs: () =>
          narrow ? (
            // A phone gets a list, not the table scrolled sideways: each job with its status, its reason and its answer.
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
                      <StatusPill tone={statusTone(review.status)}>{statusWords(review.status)}</StatusPill>
                      {JobStatus.match(review.status, {
                        Waiting: () => (
                          <Button variant="outline" size="touch" onClick={() => setView("Questions")}>
                            Answer {review.waiting}
                            <span className="sr-only"> for {review.job.code}</span>
                          </Button>
                        ),
                        Out: () => (
                          <Button
                            variant="ghost"
                            size="touch"
                            onClick={() => setLeftOut((before) => A.filter(before, (code) => code !== review.job.code))}
                          >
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
              columns={lineColumnsAtom}
              rows={jobQuestionRows}
              decisions={jobState}
              keepState={jobState}
              problemKinds={jobLineKinds}
              summary={[]}
              recheck={lineRecheck}
              words={lineWords}
              rowAction={leaveJobAction}
            />
          </div>
        )
      })}

      {/* The page counts, not the region: every number here comes from the page's own review of the jobs. */}
      <div className="flex h-16 flex-none items-center gap-2 border-t px-4 sm:px-9">
        <p role="status" className="min-w-0 flex-1 truncate text-sm text-muted-foreground tabular-nums">
          {held === 0
            ? `All ${reviews.length} jobs ready · ${linesIn} of ${linesAll} lines`
            : `${tally.ready} jobs ready, ${held} won't be imported (${A.join(
                [
                  ...(tally.waiting > 0 ? [`${tally.waiting} waiting on you`] : []),
                  ...(tally.out > 0 ? [`${tally.out} left out`] : [])
                ],
                ", "
              )}) · ${linesIn} of ${linesAll} lines`}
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

/** The jobs' columns: what each becomes and why on one line, and the one answer that fits it. */
function jobColumns(actions: {
  readonly onAnswer: () => void
  readonly onLeaveOut: (code: string) => void
  readonly onBringBack: (code: string) => void
}): ReadonlyArray<RecordColumn<JobReview>> {
  return [
    {
      id: "job",
      label: "Job",
      width: 120,
      cell: (review) => <span className="font-mono">{review.job.code}</span>,
      title: (review) => review.job.code,
      sort: (review) => review.job.code
    },
    {
      id: "making",
      label: "Making",
      width: 208,
      cell: (review) => review.job.making,
      sort: (review) => review.job.making
    },
    {
      id: "due",
      label: "Due",
      width: 112,
      cell: (review) => <span className="tabular-nums">{review.job.due}</span>,
      title: (review) => review.job.due,
      sort: (review) => review.job.due
    },
    {
      id: "lines",
      label: "Lines",
      width: 96,
      align: "right",
      cell: (review) => `${JobStatus.is.Out(review.status) ? 0 : review.importing} of ${review.job.lines.length}`,
      sort: (review) => review.job.lines.length
    },
    {
      id: "status",
      label: "Status",
      width: 150,
      cell: (review) => <StatusPill tone={statusTone(review.status)}>{statusWords(review.status)}</StatusPill>,
      title: (review) => statusWords(review.status),
      sort: (review) => statusWords(review.status)
    },
    // One line in a 36 px row; the whole sentence on hover.
    {
      id: "why",
      label: "Why",
      cell: (review) => <span className="text-muted-foreground">{review.reason}</span>,
      title: (review) => review.reason
    },
    {
      id: "answer",
      label: "Answer",
      width: 136,
      cell: (review) =>
        JobStatus.match(review.status, {
          Waiting: () => (
            <Button variant="outline" size="xs" onClick={actions.onAnswer}>
              Answer {review.waiting}
              <span className="sr-only"> for {review.job.code}</span>
            </Button>
          ),
          Out: () => (
            <Button variant="ghost" size="xs" onClick={() => actions.onBringBack(review.job.code)}>
              Bring back<span className="sr-only"> {review.job.code}</span>
            </Button>
          ),
          Ready: () => (
            <Button variant="quiet" size="xs" onClick={() => actions.onLeaveOut(review.job.code)}>
              Leave out<span className="sr-only"> {review.job.code}</span>
            </Button>
          )
        }),
      title: () => ""
    }
  ]
}
