/**
 * What `ci census` decides, as pure functions over what GitHub listed: the nearest-rank percentile, whether a window's
 * listing is whole or is halved, which runs are first attempts, the census of runs and jobs, and the lines it prints.
 *
 * **Details**
 *
 * GitHub's run listing stops at 1,000 runs for a query that filters by `created`, so a window whose listing reached
 * that is read again as two halves, until each half fits. Only first attempts (`run_attempt` 1) are counted: a run
 * started again shows its latest attempt, whose times are not the first run's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { alignedRows, groupedCount } from "../../internal/reportFormatting.ts"
import { bareJobName } from "../Check/CiPartition.schema.ts"
import type { RunRead, SpanListing, WorkflowJob, WorkflowRun } from "./Census.schema.ts"
import {
  AnswerTally,
  Census,
  CensusSpan,
  CiEvent,
  Conclusion,
  EventTally,
  JobTally,
  MainTally,
  Spread
} from "./Census.schema.ts"

/**
 * The most runs GitHub's run listing gives for one query that filters by `created`.
 *
 * @category constants
 */
export const runListingCap = 1000

/**
 * The two names a pull request needs to pass, which the goal's 15-minute target is judged on.
 *
 * @category constants
 */
export const requiredNames: ReadonlyArray<string> = ["Check, test and build", "Proofs and search of the model"]

/**
 * The percentile of some times, by nearest rank: none for no times.
 *
 * **Details**
 *
 * Nearest rank: the times are sorted from shortest, and the percentile `p` is the time at rank `ceil(p / 100 × n)`,
 * counted from 1 and held between 1 and `n`. It is always one of the times given, never a mean of two, so p50 of
 * four times is the second and p95 of twenty is the nineteenth.
 *
 * @category getters
 */
export const percentile: {
  /**
   * Data-last: the rank, from 0 to 100, for a pipe.
   *
   * **Example** (The median of three times in a pipe)
   *
   * ```ts
   * import * as Duration from "effect/Duration"
   * import { pipe } from "effect/Function"
import * as O from "effect/Option"
   * import { percentile } from "./Census.rules.ts"
   *
   * O.map(pipe([Duration.seconds(30), Duration.seconds(10), Duration.seconds(20)], percentile(50)), Duration.toSeconds)
   * // => O.some(20)
   * ```
   */
  (rank: number): (self: ReadonlyArray<Duration.Duration>) => O.Option<Duration.Duration>
  /**
   * Data-first: the times, then the rank from 0 to 100.
   *
   * **Example** (The 95th percentile of four times)
   *
   * ```ts
   * import * as Duration from "effect/Duration"
import * as O from "effect/Option"
   * import { percentile } from "./Census.rules.ts"
   *
   * O.map(percentile([Duration.seconds(4), Duration.seconds(1), Duration.seconds(3), Duration.seconds(2)], 95), Duration.toSeconds)
   * // => O.some(4)
   * ```
   */
  (self: ReadonlyArray<Duration.Duration>, rank: number): O.Option<Duration.Duration>
} = dual(2, (self: ReadonlyArray<Duration.Duration>, rank: number): O.Option<Duration.Duration> => {
  const sorted = A.sort(self, Duration.Order)
  const at = Num.clamp(Math.ceil((rank / 100) * sorted.length), { minimum: 1, maximum: sorted.length })
  return A.get(sorted, at - 1)
})

/**
 * The p50 and p95 of some times, by nearest rank.
 *
 * @category getters
 */
export const spreadOf = (times: ReadonlyArray<Duration.Duration>): Spread =>
  Spread.make({ p50: percentile(times, 50), p95: percentile(times, 95) })

/**
 * A time to the second, as an ISO 8601 instant, which GitHub's `created` filter reads.
 *
 * @category formatting
 */
export const secondText = (at: DateTime.Utc): string =>
  at.pipe(DateTime.startOf("second"), DateTime.formatIso, Str.replace(/\.\d{3}Z$/, "Z"))

/**
 * The `created` filter of a window: `<since>..<until>`, both ends counted, to the second.
 *
 * @category formatting
 */
export const spanQuery = (span: CensusSpan): string => `${secondText(span.since)}..${secondText(span.until)}`

/** Whole seconds from a window's first instant to its last. */
const spanSeconds = (span: CensusSpan): number =>
  span.since.pipe(DateTime.distance(span.until), Duration.toSeconds, Math.floor)

/**
 * Whether a window's listing holds every run of it: under the listing's cap, and as many as GitHub counted. A window
 * of one second or less cannot be halved, so its listing is taken as it is.
 *
 * @category predicates
 */
export const spanFits = (listing: SpanListing): boolean =>
  (listing.runs.length < runListingCap && listing.total <= listing.runs.length) || spanSeconds(listing.span) < 1

/**
 * A window cut in two at its middle second: the first half ends at the middle, the second starts a second after it,
 * so no run is in both.
 *
 * **Example** (Halving a day)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as DateTime from "effect/DateTime"
 * import { CensusSpan } from "./Census.schema.ts"
 * import { halves, spanQuery } from "./Census.rules.ts"
 *
 * const day = CensusSpan.make({
 *   since: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
 *   until: DateTime.makeUnsafe("2026-12-02T00:00:00Z")
 * })
 * A.map(halves(day), spanQuery)
 * // => ["2026-12-01T00:00:00Z..2026-12-01T12:00:00Z", "2026-12-01T12:00:01Z..2026-12-02T00:00:00Z"]
 * ```
 *
 * @category getters
 */
export const halves = (span: CensusSpan): readonly [CensusSpan, CensusSpan] => {
  const middle = span.since.pipe(
    DateTime.startOf("second"),
    DateTime.add({ seconds: Math.floor(spanSeconds(span) / 2) })
  )
  return [
    CensusSpan.make({ since: span.since, until: middle }),
    CensusSpan.make({ since: DateTime.add(middle, { seconds: 1 }), until: span.until })
  ]
}

/**
 * The runs listed, each once, split into first attempts and the runs started again.
 *
 * @category getters
 */
export const firstAttempts = (
  runs: ReadonlyArray<WorkflowRun>
): { readonly first: ReadonlyArray<WorkflowRun>; readonly reruns: ReadonlyArray<WorkflowRun> } => {
  const each = A.dedupeWith(runs, (one, other) => one.id === other.id)
  const first = A.filter(each, (run) => run.run_attempt === 1)
  const reruns = A.filter(each, (run) => run.run_attempt !== 1)
  return { first, reruns }
}

/** The event a run counts under, none for an event the census does not count. */
const eventOf = (run: WorkflowRun): O.Option<CiEvent> => (CiEvent.is(run.event) ? O.some(run.event) : O.none())

/**
 * The runs whose jobs the census reads: first attempts of a pull request, a merge group or a push.
 *
 * @category getters
 */
export const toMeasure = (runs: ReadonlyArray<WorkflowRun>): ReadonlyArray<WorkflowRun> =>
  A.filter(firstAttempts(runs).first, (run) => O.isSome(eventOf(run)))

/**
 * Whether something ended with one of these conclusions.
 *
 * @category predicates
 */
export const endedAs = (input: {
  readonly conclusion: O.Option<Conclusion>
  readonly as: ReadonlyArray<Conclusion>
}): boolean => O.exists(input.conclusion, (said) => A.contains(input.as, said))

/** A job's wait for a runner and its work, when it was neither cancelled nor skipped and has both times. */
const measured = (job: WorkflowJob): O.Option<{ readonly wait: Duration.Duration; readonly work: Duration.Duration }> =>
  endedAs({ conclusion: job.conclusion, as: ["cancelled", "skipped"] }) || O.isNone(job.conclusion)
    ? O.none()
    : O.map(O.all({ started: job.started_at, completed: job.completed_at }), ({ started, completed }) => ({
        wait: DateTime.distance(job.created_at, started),
        work: DateTime.distance(started, completed)
      }))

/** How the runs of one event ended. */
const eventTally = (input: { readonly event: CiEvent; readonly runs: ReadonlyArray<WorkflowRun> }): EventTally => {
  const as = (conclusion: Conclusion) =>
    A.length(A.filter(input.runs, (run) => endedAs({ conclusion: run.conclusion, as: [conclusion] })))
  const success = as("success")
  const failure = as("failure")
  const cancelled = as("cancelled")
  return EventTally.make({
    event: input.event,
    completed: input.runs.length,
    success,
    failure,
    cancelled,
    other: input.runs.length - success - failure - cancelled
  })
}

/** The time from each run being made to a required name's answer. */
const answerTally = (input: {
  readonly event: CiEvent
  readonly name: string
  readonly reads: ReadonlyArray<RunRead>
}): AnswerTally => {
  const times = A.getSomes(
    A.map(input.reads, (read) =>
      A.findFirst(read.jobs, (job) => bareJobName(job.name) === input.name).pipe(
        O.filter((job) => endedAs({ conclusion: job.conclusion, as: ["success", "failure"] })),
        O.flatMap((job) => job.completed_at),
        O.map((completed) => DateTime.distance(read.run.created_at, completed))
      )
    )
  )
  return AnswerTally.make({
    event: input.event,
    name: input.name,
    answered: times.length,
    unanswered: input.reads.length - times.length,
    time: spreadOf(times)
  })
}

/** Job names in alphabetical order. */
const byName = Order.mapInput(Order.String, (entry: readonly [string, ReadonlyArray<WorkflowJob>]) => entry[0])

/** Each job's wait and work on one event, by the job's name. */
const jobTallies = (input: {
  readonly event: CiEvent
  readonly reads: ReadonlyArray<RunRead>
}): ReadonlyArray<JobTally> =>
  A.map(
    A.sort(
      R.toEntries(
        A.groupBy(
          A.flatMap(input.reads, (read) => read.jobs),
          (job) => bareJobName(job.name)
        )
      ),
      byName
    ),
    ([name, jobs]) => {
      const times = A.getSomes(A.map(jobs, measured))
      return JobTally.make({
        event: input.event,
        name,
        runs: jobs.length,
        leftOut: jobs.length - times.length,
        wait: spreadOf(A.map(times, (time) => time.wait)),
        work: spreadOf(A.map(times, (time) => time.work))
      })
    }
  )

/**
 * The census of a window: what was listed and, for each run measured, its jobs.
 *
 * **Details**
 *
 * `listed` is every completed run the listing gave; `reads` are the runs of `toMeasure(listed)` with their jobs. Every
 * count is of first attempts; the reruns and the runs of another event are counted apart. A push to main that
 * concluded failure is a failed push of main.
 *
 * @category getters
 */
export const censusOf = (input: {
  readonly span: CensusSpan
  readonly listed: ReadonlyArray<WorkflowRun>
  readonly reads: ReadonlyArray<RunRead>
}): Census => {
  const { first, reruns } = firstAttempts(input.listed)
  const counted = A.filter(first, (run) => O.isSome(eventOf(run)))
  const runsOf = (event: CiEvent) => A.filter(counted, (run) => O.contains(eventOf(run), event))
  const readsOf = (event: CiEvent) => A.filter(input.reads, (read) => O.contains(eventOf(read.run), event))
  const mainPushes = A.filter(runsOf("push"), (run) => O.contains(run.head_branch, "main"))
  return Census.make({
    span: input.span,
    runsRead: A.dedupeWith(input.listed, (one, other) => one.id === other.id).length,
    rerunsLeftOut: reruns.length,
    otherEventsLeftOut: first.length - counted.length,
    events: A.map(CiEvent.literals, (event) => eventTally({ event, runs: runsOf(event) })),
    main: MainTally.make({
      runs: mainPushes.length,
      failed: A.length(A.filter(mainPushes, (run) => endedAs({ conclusion: run.conclusion, as: ["failure"] })))
    }),
    answers: A.flatMap(CiEvent.literals, (event) =>
      A.map(requiredNames, (name) => answerTally({ event, name, reads: readsOf(event) }))
    ),
    jobs: A.flatMap(CiEvent.literals, (event) => jobTallies({ event, reads: readsOf(event) }))
  })
}

/**
 * A time in whole seconds.
 *
 * @category formatting
 */
export const secondsWord = (time: Duration.Duration): string => time.pipe(Duration.toSeconds, groupedCount)

/**
 * A time in whole seconds, or a dash for none measured.
 *
 * @category formatting
 */
export const secondsCell = (time: O.Option<Duration.Duration>): string =>
  O.match(time, { onNone: () => "-", onSome: secondsWord })

/**
 * The fewest answered runs of an event whose p95 is judged: by nearest rank, the first count that lets one run be slow.
 *
 * @category constants
 */
export const answeredFloor = 20

/**
 * What keeps a census from passing a ceiling on each job's work, one sentence for each reason.
 *
 * **Details**
 *
 * A job is over when the p95 of its work on one event is longer than the ceiling. A job at the ceiling passes. An event
 * with fewer than {@link answeredFloor} runs that ended in success or failure is a reason too, so a window
 * that saw no merge group cannot pass.
 *
 * @category getters
 */
export const ceilingProblems = (input: {
  readonly census: Census
  readonly ceiling: Duration.Duration
}): ReadonlyArray<string> => {
  const { census, ceiling } = input
  const tooFew = (tally: EventTally): O.Option<string> => {
    const answered = tally.success + tally.failure
    return answered < answeredFloor
      ? O.some(`${tally.event}: ${groupedCount(answered)} answered runs in this window; a p95 needs ${answeredFloor}.`)
      : O.none()
  }
  const over = (tally: JobTally): O.Option<string> =>
    tally.work.p95.pipe(
      O.filter(Duration.isGreaterThan(ceiling)),
      O.map(
        (p95) =>
          `${tally.event}: ${tally.name} takes ${secondsWord(p95)} s at p95 over ${groupedCount(tally.runs - tally.leftOut)} runs, more than ${secondsWord(ceiling)} s.`
      )
    )
  return [
    ...A.filterMap(census.events, Filter.fromPredicateOption(tooFew)),
    ...A.filterMap(census.jobs, Filter.fromPredicateOption(over))
  ]
}

/** The line on main's pushes, which names a window in which main was red. */
const mainLine = (main: MainTally): string =>
  main.runs === 0
    ? "Push runs to main: none in this window."
    : `Push runs to main: ${groupedCount(main.failed)} of ${groupedCount(main.runs)} failed (${Math.round((main.failed / main.runs) * 100)}%)${
        main.failed === 0 ? ": main was green in this window." : ": main was red in this window."
      }`

/**
 * The census as a person reads it: the window, what was read and left out, main's pushes, then three tables in
 * seconds: each event's runs, the time to each required name's answer, and each job's wait and work.
 *
 * @category formatting
 */
export const censusLines = (census: Census): ReadonlyArray<string> => [
  `ci.yml runs made from ${secondText(census.span.since)} to ${secondText(census.span.until)}`,
  `${groupedCount(census.runsRead)} completed runs read; ${groupedCount(census.rerunsLeftOut)} reruns (run_attempt above 1) and ${groupedCount(census.otherEventsLeftOut)} runs of other events left out: first attempts only.`,
  mainLine(census.main),
  "Times in seconds; percentiles by nearest rank. A job cancelled, skipped or never run is left out of its wait and work, and counted under Left out.",
  "",
  "Runs by event",
  ...alignedRows([
    ["Event", "Completed", "Success", "Failure", "Cancelled", "Other"],
    ...A.map(census.events, (tally) => [
      tally.event,
      groupedCount(tally.completed),
      groupedCount(tally.success),
      groupedCount(tally.failure),
      groupedCount(tally.cancelled),
      groupedCount(tally.other)
    ])
  ]),
  "",
  "From a run being made to a required name's answer",
  ...alignedRows([
    ["Event", "Required name", "Answered", "No answer", "p50", "p95"],
    ...A.map(census.answers, (tally) => [
      tally.event,
      tally.name,
      groupedCount(tally.answered),
      groupedCount(tally.unanswered),
      secondsCell(tally.time.p50),
      secondsCell(tally.time.p95)
    ])
  ]),
  "",
  "Each job's wait for a runner and its work",
  ...alignedRows([
    ["Event", "Job", "Runs", "Left out", "Wait p50", "Wait p95", "Work p50", "Work p95"],
    ...A.map(census.jobs, (tally) => [
      tally.event,
      tally.name,
      groupedCount(tally.runs),
      groupedCount(tally.leftOut),
      secondsCell(tally.wait.p50),
      secondsCell(tally.wait.p95),
      secondsCell(tally.work.p50),
      secondsCell(tally.work.p95)
    ])
  ])
]
