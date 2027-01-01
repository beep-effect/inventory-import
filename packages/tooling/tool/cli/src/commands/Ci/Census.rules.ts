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
  CensusEvent,
  CensusSpan,
  CensusWorkflow,
  CiEvent,
  Conclusion,
  EventTally,
  JobTally,
  MainTally,
  Spread,
  UnbegunJob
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

/** The events whose runs answer the two names: a push to `main` starts neither, since nothing waits for them there. */
const answeredEvents: ReadonlyArray<CensusEvent> = ["pull_request", "merge_group"]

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
 * Whether a window holds too many runs for one listing, by GitHub's count of them, and can still be cut in two.
 *
 * **Example** (A window at the listing's cap)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import { CensusSpan } from "./Census.schema.ts"
 * import { spanOverCap } from "./Census.rules.ts"
 *
 * const span = CensusSpan.make({
 *   since: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
 *   until: DateTime.makeUnsafe("2026-12-02T00:00:00Z")
 * })
 * spanOverCap({ span, total: 999 }) // => false
 * spanOverCap({ span, total: 1000 }) // => true
 * ```
 *
 * @category predicates
 */
export const spanOverCap = (counted: { readonly span: CensusSpan; readonly total: number }): boolean =>
  counted.total >= runListingCap && spanSeconds(counted.span) >= 1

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

/**
 * The events a workflow's census counts: those a change or a push to main starts it on. Its nights and the runs a
 * person asks for are other events.
 *
 * @category getters
 */
export const countedEvents: (workflow: CensusWorkflow) => ReadonlyArray<CensusEvent> = CensusWorkflow.match({
  "ci.yml": () => CiEvent.literals,
  "hold.yml": () => CiEvent.pick(["pull_request", "merge_group"]).literals,
  "fallow.yml": () => A.of(CensusEvent.Enum.push),
  "reference.yml": () => A.of(CensusEvent.Enum.workflow_run)
})

/**
 * The runs of a workflow whose jobs the census reads: first attempts of the events it counts.
 *
 * @category getters
 */
export const toMeasure =
  (workflow: CensusWorkflow) =>
  (runs: ReadonlyArray<WorkflowRun>): ReadonlyArray<WorkflowRun> =>
    A.filter(firstAttempts(runs).first, (run) => A.some(countedEvents(workflow), (event) => event === run.event))

/**
 * Whether something ended with one of these conclusions.
 *
 * @category predicates
 */
export const endedAs = (input: {
  readonly conclusion: O.Option<Conclusion>
  readonly as: ReadonlyArray<Conclusion>
}): boolean => O.exists(input.conclusion, (said) => A.contains(input.as, said))

/**
 * Whether a job held no runner though it gives a start: a skipped job, or one cancelled while it waited.
 *
 * **Details**
 *
 * Older caches lack runner ids. For cancellations only, no start after creation then stands in for no assignment.
 *
 * @category predicates
 */
export const heldNoRunner = (job: WorkflowJob): boolean =>
  endedAs({ conclusion: job.conclusion, as: ["skipped"] }) ||
  (endedAs({ conclusion: job.conclusion, as: ["cancelled"] }) &&
    O.match(job.runner_id, {
      onNone: () => !O.exists(job.started_at, (started) => DateTime.isGreaterThan(started, job.created_at)),
      onSome: (runner) => !O.exists(runner, (id) => id > 0)
    }))

/** How long a job held its runner, when it has both times. */
const heldFor = (job: WorkflowJob): O.Option<Duration.Duration> =>
  O.map(O.all({ started: job.started_at, completed: job.completed_at }), ({ started, completed }) =>
    DateTime.distance(started, completed)
  )

/** Whether a job was cancelled after a runner took it. */
const cancelledOnRunner = (job: WorkflowJob): boolean =>
  endedAs({ conclusion: job.conclusion, as: ["cancelled"] }) && !heldNoRunner(job)

/**
 * Whether a job was cancelled on its runner before any step of it began, so it did no work there. An older cache does not
 * say, and such a job is taken to have begun.
 */
const neverBegan = (job: WorkflowJob): boolean => cancelledOnRunner(job) && O.contains(job.began_step, false)

/** How long a cancelled job that began a step held its runner before it was stopped. */
const stoppedAfter = (job: WorkflowJob): O.Option<Duration.Duration> =>
  cancelledOnRunner(job) && !neverBegan(job) ? heldFor(job) : O.none()

/** The longest of some times, none when there is none. */
const longestOf = (times: ReadonlyArray<O.Option<Duration.Duration>>): O.Option<Duration.Duration> =>
  A.last(A.sort(A.getSomes(times), Duration.Order))

/** A job's wait for a runner and its work, when it was neither cancelled nor skipped and has both times. */
const measured = (job: WorkflowJob): O.Option<{ readonly wait: Duration.Duration; readonly work: Duration.Duration }> =>
  endedAs({ conclusion: job.conclusion, as: ["cancelled", "skipped"] }) || O.isNone(job.conclusion)
    ? O.none()
    : O.map(O.all({ started: job.started_at, work: heldFor(job) }), ({ started, work }) => ({
        wait: DateTime.distance(job.created_at, started),
        work
      }))

/** How the runs of one event ended. */
const eventTally = (input: { readonly event: CensusEvent; readonly runs: ReadonlyArray<WorkflowRun> }): EventTally => {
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
  readonly event: CensusEvent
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
  readonly event: CensusEvent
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
        noRunner: A.length(A.filter(jobs, heldNoRunner)),
        stopped: longestOf(A.map(jobs, stoppedAfter)),
        unbegun: A.flatMap(input.reads, ({ run, jobs: ofRun }) =>
          A.map(
            A.filter(ofRun, (job) => bareJobName(job.name) === name && neverBegan(job)),
            (job) => UnbegunJob.make({ run: run.id, held: heldFor(job) })
          )
        ),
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
 * `listed` is every completed run of the workflow the listing gave; `reads` are the runs {@link toMeasure} picks of them,
 * with their jobs. Every count is of first attempts; the reruns and the runs of another event are counted apart. A push
 * to main that concluded failure is a failed push of main. Only `ci.yml` holds the required names, and only for a pull
 * request and a merge group, so another workflow's census has no answers and neither has a push.
 *
 * @category getters
 */
export const censusOf = (input: {
  readonly workflow: CensusWorkflow
  readonly span: CensusSpan
  readonly listed: ReadonlyArray<WorkflowRun>
  readonly reads: ReadonlyArray<RunRead>
}): Census => {
  const { first, reruns } = firstAttempts(input.listed)
  const events = countedEvents(input.workflow)
  const counted = toMeasure(input.workflow)(input.listed)
  const runsOf = (event: CensusEvent) => A.filter(counted, (run) => run.event === event)
  const readsOf = (event: CensusEvent) => A.filter(input.reads, (read) => read.run.event === event)
  const mainPushes = A.filter(runsOf("push"), (run) => O.contains(run.head_branch, "main"))
  return Census.make({
    workflow: input.workflow,
    span: input.span,
    runsRead: A.dedupeWith(input.listed, (one, other) => one.id === other.id).length,
    rerunsLeftOut: reruns.length,
    otherEventsLeftOut: first.length - counted.length,
    events: A.map(events, (event) => eventTally({ event, runs: runsOf(event) })),
    main: MainTally.make({
      runs: mainPushes.length,
      failed: A.length(A.filter(mainPushes, (run) => endedAs({ conclusion: run.conclusion, as: ["failure"] })))
    }),
    answers:
      input.workflow === CensusWorkflow.Enum["ci.yml"]
        ? A.flatMap(answeredEvents, (event) =>
            A.map(requiredNames, (name) => answerTally({ event, name, reads: readsOf(event) }))
          )
        : [],
    jobs: A.flatMap(events, (event) => jobTallies({ event, reads: readsOf(event) }))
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
 * The fewest answered runs an event is judged on, and the fewest measured runs of a job on it that let one run be slow:
 * by nearest rank, the p95 of fewer is the slowest of them.
 *
 * @category constants
 */
export const answeredFloor = 20

/**
 * What an event asked of one job over the window: how many runs started it, how many of those were measured, how many
 * were cancelled on a runner before a step began and so started nothing, and the longest p95 among the runners that held
 * it, which is its slowest run when fewer than the floor were measured.
 */
const askedOf = (census: Census) => (event: CensusEvent) => {
  const tallies = A.filter(census.jobs, (tally) => tally.event === event)
  const held = A.flatMap(tallies, (tally) =>
    A.map(Str.split(" + ")(tally.name), (name) => ({
      name,
      started: tally.runs - tally.noRunner - tally.unbegun.length,
      unbegun: tally.unbegun.length,
      measured: tally.runs - tally.leftOut,
      p95: tally.work.p95
    }))
  )
  const names = A.sort(A.dedupe(A.map(held, (one) => one.name)), Order.String)
  return A.map(names, (name) => {
    const ofJob = A.filter(held, (one) => one.name === name)
    return {
      name,
      started: Num.sumAll(A.map(ofJob, (one) => one.started)),
      unbegun: Num.sumAll(A.map(ofJob, (one) => one.unbegun)),
      measured: Num.sumAll(A.map(ofJob, (one) => one.measured)),
      longest: longestOf(A.map(ofJob, (one) => one.p95))
    }
  })
}

/**
 * The jobs no run of an event gave a runner in the window, skipped or cancelled while they waited, one sentence for each
 * event that has any.
 *
 * **Details**
 *
 * A ceiling holds on each event that starts a job, so a job an event never started is no reason against the verdict. It
 * is named all the same: the verdict says nothing about it. {@link begunNoStep} names a job that got a runner and was
 * cancelled there before a step began.
 *
 * @category getters
 */
export const notStarted = (census: Census): ReadonlyArray<string> =>
  A.filterMap(
    census.events,
    Filter.fromPredicateOption(({ event }: EventTally) => {
      const names = A.map(
        A.filter(askedOf(census)(event), (job) => job.started === 0 && job.unbegun === 0),
        (job) => job.name
      )
      return A.isReadonlyArrayNonEmpty(names)
        ? O.some(`${event}: not started in this window, so not judged: ${A.join(names, ", ")}.`)
        : O.none()
    })
  )

/**
 * The jobs an event's runs cancelled on a runner before any step of them began, one sentence for each event that has any,
 * each job with its runs and how long each held the runner.
 *
 * **Details**
 *
 * A newer run of the same change can cancel a job that GitHub has just given a runner, and the job can then stay on it for
 * minutes without doing anything. That time says nothing of how long the job takes, so it is no reason against the
 * verdict, and it is named so a reader sees what was not judged. A job that failed or timed out is judged, with a step
 * begun or not.
 *
 * @category getters
 */
export const begunNoStep = (census: Census): ReadonlyArray<string> =>
  A.filterMap(
    census.events,
    Filter.fromPredicateOption(({ event }: EventTally) => {
      const each = A.map(
        A.filter(census.jobs, (tally) => tally.event === event && A.isReadonlyArrayNonEmpty(tally.unbegun)),
        (tally) =>
          `${tally.name} (${A.join(
            A.map(tally.unbegun, ({ run, held }) => `run ${run}, ${secondsCell(held)} s`),
            "; "
          )})`
      )
      return A.isReadonlyArrayNonEmpty(each)
        ? O.some(`${event}: cancelled on a runner before a step began, so not judged: ${A.join(each, ", ")}.`)
        : O.none()
    })
  )

/**
 * The jobs each event started and that have fewer than {@link answeredFloor} measured runs on it, one sentence for each
 * event that has any, each job with how many of the runs that started it were measured and its slowest run.
 *
 * **Details**
 *
 * Some jobs start only for a change that reaches them, so an event with enough runs can hold few of theirs. Such a job
 * is judged by its slowest run, the strictest reading its runs allow: none of them may be over. {@link ceilingProblems}
 * holds a job that has no measured run at all.
 *
 * @category getters
 */
export const slowestJudged = (census: Census): ReadonlyArray<string> =>
  A.filterMap(
    census.events,
    Filter.fromPredicateOption(({ event }: EventTally) => {
      const few = A.filter(askedOf(census)(event), (job) => job.measured > 0 && job.measured < answeredFloor)
      const each = A.map(
        few,
        (job) =>
          `${job.name} (${groupedCount(job.measured)} of ${groupedCount(job.started)} started, ${secondsCell(job.longest)} s)`
      )
      return A.isReadonlyArrayNonEmpty(each)
        ? O.some(
            `${event}: judged by the slowest run, with fewer than ${answeredFloor} measured (measured runs, slowest): ${A.join(each, ", ")}.`
          )
        : O.none()
    })
  )

/**
 * What keeps a census from passing a ceiling on each job's work, one sentence for each reason.
 *
 * **Details**
 *
 * A job is over when the p95 of its work on one event is longer than the ceiling. A job at the ceiling passes. An event
 * with fewer than {@link answeredFloor} runs that ended in success or failure is a reason too, so a window
 * that saw no merge group cannot pass. So is a job the event started that no run measured. A job with fewer than
 * {@link answeredFloor} measured runs is over when one of them is: {@link slowestJudged} names those jobs.
 *
 * A cancelled run measures nothing, yet one stopped after it had held its runner for longer than the ceiling took longer
 * than the ceiling. It is a reason whatever the p95, so a job stopped at its own time limit cannot pass on the runs that
 * ended. One that began no step did no work there: {@link begunNoStep} names it, and it is no reason.
 *
 * The plan packs short jobs onto one runner, whose name joins theirs with " + ", and packs them differently from one
 * pull request to the next. So a job's measured runs are counted over every runner that held it, while each runner's own
 * time is what the ceiling judges. {@link notStarted} names the jobs an event only skipped.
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
  const unmeasured = ({ event }: EventTally): ReadonlyArray<string> =>
    A.map(
      A.filter(askedOf(census)(event), (job) => job.started > 0 && job.measured === 0),
      (job) =>
        `${event}: ${job.name} was measured in none of the ${groupedCount(job.started)} runs that started it, so nothing says how long it takes.`
    )
  const over = (tally: JobTally): O.Option<string> =>
    tally.work.p95.pipe(
      O.filter(Duration.isGreaterThan(ceiling)),
      O.map(
        (p95) =>
          `${tally.event}: ${tally.name} takes ${secondsWord(p95)} s at p95 over ${groupedCount(tally.runs - tally.leftOut)} runs, more than ${secondsWord(ceiling)} s.`
      )
    )
  const cutOff = (tally: JobTally): O.Option<string> =>
    tally.stopped.pipe(
      O.filter(Duration.isGreaterThan(ceiling)),
      O.map(
        (stopped) =>
          `${tally.event}: ${tally.name} was cancelled after ${secondsWord(stopped)} s on its runner, more than ${secondsWord(ceiling)} s, so it takes longer than that.`
      )
    )
  return [
    ...A.filterMap(census.events, Filter.fromPredicateOption(tooFew)),
    ...A.flatMap(census.events, unmeasured),
    ...A.filterMap(census.jobs, Filter.fromPredicateOption(over)),
    ...A.filterMap(census.jobs, Filter.fromPredicateOption(cutOff))
  ]
}

/** The line on main's pushes, which names a window in which main was red. */
const mainLine = (main: MainTally): string =>
  main.runs === 0
    ? "Push runs to main: none in this window."
    : `Push runs to main: ${groupedCount(main.failed)} of ${groupedCount(main.runs)} failed (${Math.round((main.failed / main.runs) * 100)}%)${
        main.failed === 0 ? ": main was green in this window." : ": main was red in this window."
      }`

/** The table of the time to each required name's answer, a blank line before it. */
const answerLines = (answers: ReadonlyArray<AnswerTally>): ReadonlyArray<string> => [
  "",
  "From a run being made to a required name's answer",
  ...alignedRows([
    ["Event", "Required name", "Answered", "No answer", "p50", "p95"],
    ...A.map(answers, (tally) => [
      tally.event,
      tally.name,
      groupedCount(tally.answered),
      groupedCount(tally.unanswered),
      secondsCell(tally.time.p50),
      secondsCell(tally.time.p95)
    ])
  ])
]

/**
 * The census as a person reads it: the workflow and the window, what was read and left out, main's pushes where it runs on
 * them, then the tables in seconds: each event's runs, the time to each required name's answer where it holds them, and
 * each job's wait and work.
 *
 * @category formatting
 */
export const censusLines = (census: Census): ReadonlyArray<string> => [
  `${census.workflow} runs made from ${secondText(census.span.since)} to ${secondText(census.span.until)}`,
  `${groupedCount(census.runsRead)} completed runs read; ${groupedCount(census.rerunsLeftOut)} reruns (run_attempt above 1) and ${groupedCount(census.otherEventsLeftOut)} runs of other events left out: first attempts only.`,
  ...(A.some(census.events, (tally) => tally.event === CensusEvent.Enum.push) ? [mainLine(census.main)] : []),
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
  ...(A.isReadonlyArrayNonEmpty(census.answers) ? answerLines(census.answers) : []),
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
