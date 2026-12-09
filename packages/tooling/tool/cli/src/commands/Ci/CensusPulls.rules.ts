/**
 * What `ci census-pulls` decides, as pure functions over what GitHub listed: a job's billed minutes, a pull request's
 * class of change, the pull request a run belongs to, the runs and billed job-minutes of each event over the pull
 * requests merged, the time from a push to both required gates, and the lines it prints.
 *
 * **Details**
 *
 * Every run of the window is read at its latest attempt, the one the listing shows; the attempts before it are counted
 * apart. The ratios over the merged pull requests are ratios over the window: every run, whether its pull request
 * merged or not, divided by the pull requests merged in it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { alignedRows, groupedCount } from "../../internal/reportFormatting.ts"
import { isDocument } from "../Check/CheckProfile.schema.ts"
import { percentile, requiredNames } from "./Census.rules.ts"
import type { CensusSpan, Conclusion, RunRead, WorkflowJob, WorkflowRun } from "./Census.schema.ts"
import { CiEvent } from "./Census.schema.ts"
import type { FilesPage, PullRequestNode } from "./CensusPulls.schema.ts"
import {
  ClassGates,
  EventCost,
  GateTimes,
  PerMerged,
  PullChangeClass,
  PullRequestRead,
  PullsCensus,
  RunCost,
  Spread90
} from "./CensusPulls.schema.ts"

/** Whether something ended with one of these conclusions. */
const endedAs = (input: {
  readonly conclusion: O.Option<Conclusion>
  readonly as: ReadonlyArray<Conclusion>
}): boolean => O.exists(input.conclusion, (said) => A.contains(input.as, said))

/**
 * The minutes GitHub bills for a job: its length rounded up to a whole minute.
 *
 * **Details**
 *
 * A job counts when it has both `started_at` and `completed_at` and was not skipped; a cancelled job that started
 * counts, since it held a runner. A length of zero or less is 0, and every other job is 0.
 *
 * @category getters
 */
export const billedMinutes = (job: WorkflowJob): number =>
  endedAs({ conclusion: job.conclusion, as: ["skipped"] })
    ? 0
    : O.match(O.all({ started: job.started_at, completed: job.completed_at }), {
        onNone: () => 0,
        onSome: ({ started, completed }) =>
          Math.max(0, Math.ceil(started.pipe(DateTime.distance(completed), Duration.toMillis) / 60_000))
      })

/** The billed minutes of a run's jobs, at the attempt read. */
const runMinutes = (read: RunRead): number => Num.sumAll(A.map(read.jobs, billedMinutes))

/**
 * A pull request's class of change by its file paths, with the repository's own rule of what is a document.
 *
 * **Details**
 *
 * Code when any path read is not a document; documents when every path is one and the paths read are as many as
 * GitHub says it changes; unread otherwise.
 *
 * @category getters
 */
export const classOf = (pull: PullRequestRead): PullChangeClass =>
  !A.every(pull.paths, isDocument)
    ? PullChangeClass.Enum.Code
    : O.contains(pull.fileCount, pull.paths.length)
      ? PullChangeClass.Enum.Documents
      : PullChangeClass.Enum.Unread

/** Whether an instant falls in a pull request's life, from its opening to its closing, open-ended while open. */
const inLife = (input: { readonly pull: PullRequestRead; readonly at: DateTime.Utc }): boolean =>
  DateTime.isGreaterThanOrEqualTo(input.at, input.pull.createdAt) &&
  O.match(input.pull.closedAt, {
    onNone: () => true,
    onSome: (closed) => DateTime.isLessThanOrEqualTo(input.at, closed)
  })

/**
 * The pull request a pull request run belongs to: the one whose branch is the run's and whose life holds the run's
 * making. None when no pull request matches, or more than one does.
 *
 * @category getters
 */
export const pullRequestOf = (input: {
  readonly run: WorkflowRun
  readonly pulls: ReadonlyArray<PullRequestRead>
}): O.Option<PullRequestRead> => {
  const matching = A.filter(
    input.pulls,
    (pull) => O.contains(input.run.head_branch, pull.headRefName) && inLife({ pull, at: input.run.created_at })
  )
  return matching.length === 1 ? A.head(matching) : O.none()
}

/**
 * The class of change of a run: its pull request's, unread when no one pull request was found for it.
 *
 * @category getters
 */
export const runClass = (input: {
  readonly run: WorkflowRun
  readonly pulls: ReadonlyArray<PullRequestRead>
}): PullChangeClass => O.match(pullRequestOf(input), { onNone: () => PullChangeClass.Enum.Unread, onSome: classOf })

/**
 * Some runs' count, cancellations and billed job-minutes, and each over the pull requests merged.
 *
 * @category getters
 */
export const runCostOf = (input: { readonly reads: ReadonlyArray<RunRead>; readonly merged: number }): RunCost => {
  const cancelledReads = A.filter(input.reads, (read) =>
    endedAs({ conclusion: read.run.conclusion, as: ["cancelled"] })
  )
  const runs = input.reads.length
  const cancelled = cancelledReads.length
  const billed = Num.sumAll(A.map(input.reads, runMinutes))
  const cancelledMinutes = Num.sumAll(A.map(cancelledReads, runMinutes))
  const over = (value: number) => Num.divide(value, input.merged)
  return RunCost.make({
    runs,
    cancelled,
    billedMinutes: billed,
    cancelledMinutes,
    perMerged: O.map(
      O.all({
        runs: over(runs),
        cancelled: over(cancelled),
        billedMinutes: over(billed),
        cancelledMinutes: over(cancelledMinutes)
      }),
      PerMerged.make
    )
  })
}

/** The p50 and p90 of some times, by nearest rank. */
const spread90Of = (times: ReadonlyArray<Duration.Duration>): Spread90 =>
  Spread90.make({ p50: percentile(times, 50), p90: percentile(times, 90) })

/**
 * The time from a run being made to the later end of both required names, and whether both passed. None when the run
 * was cancelled, or when either name is absent, did not conclude success or failure, or has no end.
 *
 * **Details**
 *
 * A cancelled run answers nothing, whatever its gates say: a required name still runs when the jobs it waits for were
 * cancelled, and concludes failure within seconds.
 *
 * @category getters
 */
export const bothGates = (read: RunRead): O.Option<{ readonly time: Duration.Duration; readonly green: boolean }> =>
  O.map(
    O.all(
      A.map(requiredNames, (name) =>
        A.findFirst(
          read.jobs,
          (job) => job.name === name && !endedAs({ conclusion: read.run.conclusion, as: ["cancelled"] })
        ).pipe(
          O.filter((job) => endedAs({ conclusion: job.conclusion, as: ["success", "failure"] })),
          O.flatMap((job) =>
            O.map(job.completed_at, (completed) => ({
              time: DateTime.distance(read.run.created_at, completed),
              passed: endedAs({ conclusion: job.conclusion, as: ["success"] })
            }))
          )
        )
      )
    ),
    (ends) => ({
      time: A.reduce(ends, Duration.zero, (latest, end) => Duration.max(latest, end.time)),
      green: A.every(ends, (end) => end.passed)
    })
  )

/**
 * The time to both required gates over some first attempts of pull request runs.
 *
 * @category getters
 */
export const gateTimesOf = (reads: ReadonlyArray<RunRead>): GateTimes => {
  const answered = A.getSomes(A.map(reads, bothGates))
  const green = A.filter(answered, (end) => end.green)
  return GateTimes.make({
    runs: reads.length,
    answered: answered.length,
    green: green.length,
    answeredTime: spread90Of(A.map(answered, (end) => end.time)),
    greenTime: spread90Of(A.map(green, (end) => end.time))
  })
}

/** The event a run counts under, none for any other event. */
const eventOf = (run: WorkflowRun): O.Option<CiEvent> => (S.is(CiEvent)(run.event) ? O.some(run.event) : O.none())

/**
 * The census of a window: what was listed, each run's jobs at its latest attempt, and the pull requests read.
 *
 * **Details**
 *
 * `listed` is every completed run the listing gave; `reads` are those runs, each once, with their jobs; `pulls` are
 * the pull requests updated since the window began. A pull request counts as merged when its `mergedAt` is in the
 * window. The gate times are over first attempts of pull request runs, each in its class of change.
 *
 * @category getters
 */
export const pullsCensusOf = (input: {
  readonly span: CensusSpan
  readonly listed: ReadonlyArray<WorkflowRun>
  readonly reads: ReadonlyArray<RunRead>
  readonly pulls: ReadonlyArray<PullRequestRead>
}): PullsCensus => {
  const each = A.dedupeWith(input.listed, (one, other) => one.id === other.id)
  const reads = A.dedupeWith(input.reads, (one, other) => one.run.id === other.run.id)
  const merged = A.length(
    A.filter(input.pulls, (pull) =>
      O.exists(pull.mergedAt, DateTime.between({ minimum: input.span.since, maximum: input.span.until }))
    )
  )
  const readsOf = (event: CiEvent) => A.filter(reads, (read) => O.contains(eventOf(read.run), event))
  const pullRuns = readsOf("pull_request")
  const firstPullRuns = A.filter(pullRuns, (read) => read.run.run_attempt === 1)
  const ofClass = (changeClass: PullChangeClass) =>
    A.filter(firstPullRuns, (read) => runClass({ run: read.run, pulls: input.pulls }) === changeClass)
  return PullsCensus.make({
    span: input.span,
    runsRead: each.length,
    earlierAttemptsUnread: Num.sumAll(A.map(each, (run) => run.run_attempt - 1)),
    pullRequestsRead: input.pulls.length,
    merged,
    events: A.map(CiEvent.literals, (event) =>
      EventCost.make({ event, cost: runCostOf({ reads: readsOf(event), merged }) })
    ),
    otherEvents: runCostOf({ reads: A.filter(reads, (read) => O.isNone(eventOf(read.run))), merged }),
    total: runCostOf({ reads, merged }),
    gateRerunsLeftOut: pullRuns.length - firstPullRuns.length,
    gates: A.map(PullChangeClass.literals, (changeClass) =>
      ClassGates.make({ changeClass, gates: gateTimesOf(ofClass(changeClass)) })
    ),
    allGates: gateTimesOf(firstPullRuns)
  })
}

/**
 * Whether a pull request's files must be read further: more pages follow and every path read so far is a document,
 * so a later path could make it code.
 *
 * @category predicates
 */
export const readsMoreFiles = (input: { readonly paths: ReadonlyArray<string>; readonly page: FilesPage }): boolean =>
  input.page.pageInfo.hasNextPage && A.every(input.paths, isDocument)

/**
 * Whether a page of pull requests, most recently updated first, ends before an instant, so no later page holds one
 * updated after it.
 *
 * @category predicates
 */
export const endsBefore = (input: {
  readonly nodes: ReadonlyArray<PullRequestNode>
  readonly since: DateTime.Utc
}): boolean => O.exists(A.last(input.nodes), (node) => DateTime.isLessThan(node.updatedAt, input.since))

/**
 * A listed pull request with the paths read for it.
 *
 * @category constructors
 */
export const pullRequestRead = (input: {
  readonly node: PullRequestNode
  readonly paths: ReadonlyArray<string>
}): PullRequestRead =>
  PullRequestRead.make({
    number: input.node.number,
    headRefName: input.node.headRefName,
    createdAt: input.node.createdAt,
    closedAt: input.node.closedAt,
    mergedAt: input.node.mergedAt,
    paths: input.paths,
    fileCount: O.map(input.node.files, (files) => files.totalCount)
  })

/** A time to the second, as an ISO 8601 instant. */
const secondText = (at: DateTime.Utc): string =>
  at.pipe(DateTime.startOf("second"), DateTime.formatIso, Str.replace(/\.\d{3}Z$/, "Z"))

/** A time in whole seconds, or a dash for none measured. */
const secondsCell = (time: O.Option<Duration.Duration>): string =>
  O.match(time, { onNone: () => "-", onSome: (some) => some.pipe(Duration.toSeconds, groupedCount) })

/** A ratio to one decimal, or a dash when no pull request merged. */
const ratioCell = (ratio: O.Option<number>): string =>
  O.match(ratio, { onNone: () => "-", onSome: (some) => `${Num.round(some, 1)}` })

/** A row of the cost table. */
const costRow = ({ label, cost }: { readonly label: string; readonly cost: RunCost }): ReadonlyArray<string> => [
  label,
  groupedCount(cost.runs),
  groupedCount(cost.cancelled),
  groupedCount(cost.billedMinutes),
  groupedCount(cost.cancelledMinutes),
  cost.perMerged.pipe(
    O.map((per) => per.runs),
    ratioCell
  ),
  cost.perMerged.pipe(
    O.map((per) => per.cancelled),
    ratioCell
  ),
  cost.perMerged.pipe(
    O.map((per) => per.billedMinutes),
    ratioCell
  ),
  cost.perMerged.pipe(
    O.map((per) => per.cancelledMinutes),
    ratioCell
  )
]

/** A row of the gate table. */
const gateRow = ({ label, gates }: { readonly label: string; readonly gates: GateTimes }): ReadonlyArray<string> => [
  label,
  groupedCount(gates.runs),
  groupedCount(gates.answered),
  secondsCell(gates.answeredTime.p50),
  secondsCell(gates.answeredTime.p90),
  groupedCount(gates.green),
  secondsCell(gates.greenTime.p50),
  secondsCell(gates.greenTime.p90)
]

/** A class of change as the table names it. */
const classWord = PullChangeClass.match({ Code: () => "code", Documents: () => "documents", Unread: () => "unread" })

/** The sentence on the merged pull requests, which says what the ratios divide by. */
const mergedLine = (census: PullsCensus): string =>
  census.merged === 0
    ? `${groupedCount(census.pullRequestsRead)} pull requests read; none merged in this window, so no ratio per merged pull request.`
    : `${groupedCount(census.pullRequestsRead)} pull requests read; ${groupedCount(census.merged)} merged in this window. Each "per merged" figure is a ratio over the window: every run in it, whether its pull request merged or not, over the ${groupedCount(census.merged)} merged.`

/**
 * The census as a person reads it: the window, what was read and not counted, the merged pull requests, then two
 * tables: each event's runs and billed job-minutes with their ratios over the merged, and the time from a push to both
 * required gates for each class of change, in seconds.
 *
 * @category formatting
 */
export const pullsCensusLines = (census: PullsCensus): ReadonlyArray<string> => [
  `ci.yml runs made from ${secondText(census.span.since)} to ${secondText(census.span.until)}`,
  `${groupedCount(census.runsRead)} completed runs read, every event, each at its latest attempt; ${groupedCount(census.earlierAttemptsUnread)} earlier attempts not read, so their jobs are not counted.`,
  mergedLine(census),
  "Billed job-minutes: each job that started and ended and was not skipped, its length rounded up to a whole minute; a cancelled job that started counts.",
  "",
  "Runs and billed job-minutes by event",
  ...alignedRows([
    [
      "Event",
      "Runs",
      "Cancelled",
      "Billed min",
      "Min in cancelled",
      "Runs/merged",
      "Cancelled/merged",
      "Min/merged",
      "Cancelled min/merged"
    ],
    ...A.map(census.events, (row) => costRow({ label: row.event, cost: row.cost })),
    costRow({ label: "other", cost: census.otherEvents }),
    costRow({ label: "all", cost: census.total })
  ]),
  "",
  "From a push to both required gates, by class of change",
  `First attempts of pull_request runs, from the run being made to the later end of "${A.join(requiredNames, '" and "')}"; ${groupedCount(census.gateRerunsLeftOut)} reruns left out. Answered: the run was not cancelled and both concluded success or failure; green: both success. Seconds, nearest rank.`,
  ...alignedRows([
    ["Class", "Runs", "Answered", "Answered p50", "Answered p90", "Green", "Green p50", "Green p90"],
    ...A.map(census.gates, (row) => gateRow({ label: classWord(row.changeClass), gates: row.gates })),
    gateRow({ label: "all", gates: census.allGates })
  ])
]
