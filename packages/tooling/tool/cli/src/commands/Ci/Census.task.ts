/**
 * `ci census`'s program: reads the account's core quota, counts the completed runs of a workflow made in a window and
 * refuses a listing that alone would take more than the census may make, cuts the window in halves until GitHub counts
 * each under its listing's cap, lists them through `gh`, counts the calls the jobs reads would take, refuses a census
 * that would take more than half of what remained (or reads part of it under `--budget`), reads the jobs of each run
 * not in the cache four runs at a time (each `gh` call tried again twice on a failure), and prints the census
 * (`Census.rules.ts`) as tables or as JSON, with a line on the calls it made.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import * as Struct from "effect/Struct"

import type { CheckFailed } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import { emit, err } from "../../Report.schema.ts"
import {
  begunNoStep,
  ceilingProblems,
  censusLines,
  censusOf,
  halves,
  notStarted,
  secondsWord,
  slowestJudged,
  spanFits,
  spanOverCap,
  toMeasure
} from "./Census.rules.ts"
import type { CensusWorkflow, SpanListing, WorkflowJob, WorkflowRun } from "./Census.schema.ts"
import { Census, CensusSpan, RunRead } from "./Census.schema.ts"
import { AttemptRef, CensusCache } from "./CensusCache.service.ts"
import {
  countingCalls,
  listingCalls,
  listingRefusal,
  partialText,
  planOf,
  refusalText,
  summaryLine
} from "./CensusQuota.rules.ts"
import type { CoreQuota } from "./CensusQuota.schema.ts"
import { CallCount, CallPlan, CensusTake, RunsWithJobs } from "./CensusQuota.schema.ts"
import { CiGitHub, RunsQuery } from "./CiGitHub.service.ts"
import type { TimeLimit } from "./TimeLimit.task.ts"
import { noLimit } from "./TimeLimit.task.ts"

/**
 * How many `gh` calls the census makes at once.
 *
 * @category constants
 */
export const ghAtOnce = 4

/**
 * A `gh` call tried again twice, a second then two apart, since GitHub's API answers a long read with an
 * occasional 502. A 403 stops immediately. Its failure stays the call's own.
 *
 * @category combinators
 */
export const ghAgain = <A, R>(call: Effect.Effect<A, RepoError, R>): Effect.Effect<A, RepoError, R> =>
  Effect.retry(call, {
    times: 2,
    schedule: Schedule.exponential("1 second"),
    while: (failure) => !/\b403\b/.test(failure.message)
  })

/**
 * What a census command is given on its command line.
 *
 * @category models
 */
export interface CensusOptions {
  readonly since: O.Option<DateTime.Utc>
  readonly until: O.Option<DateTime.Utc>
  readonly repo: O.Option<string>
  readonly budget: O.Option<number>
  readonly json: boolean
}

/**
 * Every listing made of a window's completed runs of a workflow: one when it fits, else that one (which reached
 * GitHub's cap and counts only for its calls) and each half's listings. A listing's runs count when it fits.
 *
 * @category programs
 */
export const listingsOf = Effect.fn("Census.listingsOf")(function* (
  query: RunsQuery
): Effect.fn.Return<ReadonlyArray<SpanListing>, RepoError, CiGitHub> {
  const github = yield* CiGitHub
  const { repository, workflow } = query
  const listing = yield* github.runsIn(query).pipe(ghAgain)
  if (spanFits(listing)) return A.of(listing)
  const [early, late] = halves(query.span)
  const first = yield* listingsOf(RunsQuery.make({ repository, workflow, span: early }))
  const second = yield* listingsOf(RunsQuery.make({ repository, workflow, span: late }))
  return pipe(A.of(listing), A.appendAll(first), A.appendAll(second))
})

/** The runs of the listings that fit; a listing that reached the cap was listed again by halves. */
const runsListed = (listings: ReadonlyArray<SpanListing>): ReadonlyArray<WorkflowRun> =>
  pipe(
    listings,
    A.filter(spanFits),
    A.flatMap((listing) => listing.runs)
  )

/** A window and how many runs GitHub counts in it. */
interface CountedSpan {
  readonly span: CensusSpan
  readonly total: number
}

/** The windows to list in place of one, from the oldest, and the calls that counted them. */
interface SpansToList {
  readonly spans: ReadonlyArray<CensusSpan>
  readonly calls: number
}

/** Cuts each counted window that is over the listing's cap in halves and counts those, until every one is under it. */
const spansToList = Effect.fn("Census.spansToList")(function* (input: {
  readonly query: RunsQuery
  readonly counted: ReadonlyArray<CountedSpan>
}): Effect.fn.Return<SpansToList, RepoError, CiGitHub> {
  const github = yield* CiGitHub
  const { repository, workflow } = input.query
  const over = A.filter(input.counted, spanOverCap)
  if (A.isReadonlyArrayEmpty(over)) {
    const spans = A.map(input.counted, (one) => one.span)
    return {
      spans: A.sort(
        spans,
        Order.mapInput(DateTime.Order, (span: CensusSpan) => span.since)
      ),
      calls: 0
    }
  }
  const cut = yield* Effect.forEach(
    A.flatMap(over, (one) => halves(one.span)),
    (span) =>
      github.runsCount(RunsQuery.make({ repository, workflow, span })).pipe(
        ghAgain,
        Effect.map((total): CountedSpan => ({ span, total }))
      ),
    { concurrency: ghAtOnce }
  )
  const under = A.filter(input.counted, (one) => !spanOverCap(one))
  const rest = yield* spansToList({ query: input.query, counted: A.appendAll(under, cut) })
  return { spans: rest.spans, calls: rest.calls + cut.length }
})

/**
 * A window's completed runs as GitHub listed them, the calls that took, and the quota read before them.
 *
 * @category models
 */
export interface ListedWindow {
  /** Every run the listing gave. */
  readonly runs: ReadonlyArray<WorkflowRun>
  /** The calls that counted and listed them; none for a listing kept from before. */
  readonly calls: number
  /** The core quota as it stood before the calls. */
  readonly quota: CoreQuota
}

/**
 * The completed runs of a window, listed under GitHub's quota.
 *
 * **Details**
 *
 * Reads the core quota (which costs no call of it), counts the window's runs with one call, and fails in words,
 * listing nothing, when the listing alone would take more than the census may make. A window GitHub counts at the
 * listing's cap or over is cut in halves, each counted with one call, before any page is read; the windows are then
 * listed four at a time.
 *
 * @category programs
 */
export const listedWindow = Effect.fn("Census.listedWindow")(function* (input: {
  readonly query: RunsQuery
  readonly budget: O.Option<number>
}): Effect.fn.Return<ListedWindow, RepoError, CiGitHub> {
  const github = yield* CiGitHub
  const { query, budget } = input
  const { repository, workflow } = query
  const quota = yield* github.coreQuota.pipe(ghAgain)
  const total = yield* github.runsCount(query).pipe(ghAgain)
  const tooMany = listingRefusal({ runs: total, quota, budget })
  if (O.isSome(tooMany)) return yield* RepoError.make({ path: "ci census", message: tooMany.value })
  const cut = yield* spansToList({ query, counted: [{ span: query.span, total }] })
  const listed = yield* Effect.forEach(
    cut.spans,
    (span) => listingsOf(RunsQuery.make({ repository, workflow, span })),
    { concurrency: ghAtOnce }
  )
  const listings = A.flatten(listed)
  return { runs: runsListed(listings), calls: countingCalls + cut.calls + listingCalls(listings), quota }
})

/** The attempt of a listed run whose jobs are read: the attempt the listing gave, its latest. */
const attemptOf = (input: { readonly repository: string; readonly run: WorkflowRun }): AttemptRef =>
  AttemptRef.make({ repository: input.repository, id: input.run.id, attempt: input.run.run_attempt })

/** The runs from the oldest made. */
const byMade: Order.Order<WorkflowRun> = Order.mapInput(DateTime.Order, (run: WorkflowRun) => run.created_at)

/**
 * The jobs of the runs chosen from a listed window, guarded by GitHub's quota and a time limit.
 *
 * **Details**
 *
 * Reads from the cache the jobs of each run chosen, at the attempt the listing gave, counts the calls left to make,
 * the listing's and one for each run not kept, and fails in words when they would take more than half of what remained
 * before the listing.
 * With a budget it reads the oldest runs not kept that fit in it. The runs it did not read, for the budget or for the
 * time, are left, and `plan.left` counts them. Each run's jobs are kept as they are read, so a read that is stopped
 * loses only the runs being read.
 *
 * @category programs
 */
export const jobsOfListed = Effect.fn("Census.jobsOfListed")(function* (input: {
  readonly repository: string
  readonly listing: ListedWindow
  readonly chosen: ReadonlyArray<WorkflowRun>
  readonly budget: O.Option<number>
  readonly limit: TimeLimit
}): Effect.fn.Return<RunsWithJobs, RepoError, CiGitHub | CensusCache> {
  const github = yield* CiGitHub
  const cache = yield* CensusCache
  const { repository, listing } = input
  const looked = yield* Effect.forEach(
    input.chosen,
    (run) => cache.kept(attemptOf({ repository, run })).pipe(Effect.map((jobs) => ({ run, jobs }))),
    { concurrency: ghAtOnce }
  )
  const hits = pipe(
    looked,
    A.map((one) => O.map(one.jobs, (jobs: ReadonlyArray<WorkflowJob>) => RunRead.make({ run: one.run, jobs }))),
    A.getSomes
  )
  const misses = pipe(
    looked,
    A.filter((one) => O.isNone(one.jobs)),
    A.map((one) => one.run)
  )
  const count = CallCount.make({
    listing: listing.calls,
    cached: hits.length,
    uncached: misses.length,
    quota: listing.quota,
    budget: input.budget
  })
  const plan = planOf(count)
  if (plan.refused) return yield* RepoError.make({ path: "ci census", message: refusalText({ count, plan }) })
  const started = yield* Ref.make(0)
  const answered = yield* Effect.forEach(
    pipe(misses, A.sort(byMade), A.take(plan.reads)),
    (run) =>
      Ref.update(started, Num.increment).pipe(
        Effect.andThen(github.attemptJobs(attemptOf({ repository, run })).pipe(ghAgain)),
        Effect.map((jobs) => RunRead.make({ run, jobs })),
        input.limit.run
      ),
    { concurrency: ghAtOnce }
  )
  const fresh = A.getSomes(answered)
  const made = yield* Ref.get(started)
  const quota = yield* github.coreQuota.pipe(ghAgain)
  const done = Struct.assign(plan, { reads: fresh.length, left: misses.length - fresh.length })
  return RunsWithJobs.make({
    listed: listing.runs,
    reads: A.appendAll(hits, fresh),
    plan: CallPlan.make(done),
    made: count.listing + made,
    fromCache: hits.length,
    quota
  })
})

/** What a guarded read of a window is given. */
interface RunsWithJobsOptions {
  /** The window and the repository. */
  readonly query: RunsQuery
  /** The runs whose jobs are read, chosen from every run the listing gave. */
  readonly choose: (listed: ReadonlyArray<WorkflowRun>) => ReadonlyArray<WorkflowRun>
  /** The most calls the read may make; none for half of what remains. */
  readonly budget: O.Option<number>
}

/**
 * A window's runs with the jobs of the runs chosen, guarded by GitHub's quota: the window listed (`listedWindow`), then
 * the jobs of each run `choose` picks read (`jobsOfListed`), however long they take.
 *
 * @category programs
 */
export const runsWithJobs = Effect.fn("Census.runsWithJobs")(function* (
  options: RunsWithJobsOptions
): Effect.fn.Return<RunsWithJobs, RepoError, CiGitHub | CensusCache> {
  const { query, budget } = options
  const listing = yield* listedWindow({ query, budget })
  return yield* jobsOfListed({
    repository: query.repository,
    listing,
    chosen: options.choose(listing.runs),
    budget,
    limit: noLimit
  })
})

/**
 * The census of a window: its runs listed and the jobs of each run measured read, guarded by GitHub's quota; no
 * census while the read left runs for the next one.
 *
 * @category programs
 */
export const censusIn = Effect.fn("Census.censusIn")(function* (input: {
  readonly query: RunsQuery
  readonly budget: O.Option<number>
}): Effect.fn.Return<CensusTake, RepoError, CiGitHub | CensusCache> {
  const { workflow, span } = input.query
  const read = yield* runsWithJobs({ query: input.query, choose: toMeasure(workflow), budget: input.budget })
  const census =
    read.plan.left > 0 ? O.none<Census>() : O.some(censusOf({ workflow, span, listed: read.listed, reads: read.reads }))
  return CensusTake.make({ census, read })
})

/**
 * The window a census reads, from its options: `--until` or now, and `--since` or seven days before it. Fails in words,
 * under the command's name, when the window starts after it ends. It asks GitHub nothing.
 *
 * @category programs
 */
export const windowSpan = Effect.fn("Census.windowSpan")(function* (input: {
  readonly command: string
  readonly options: Pick<CensusOptions, "since" | "until">
}): Effect.fn.Return<CensusSpan, RepoError> {
  const { options } = input
  const now = yield* DateTime.now
  const until = O.getOrElse(options.until, () => now)
  const since = O.getOrElse(options.since, () => DateTime.subtract(until, { days: 7 }))
  if (DateTime.isGreaterThan(since, until)) {
    return yield* RepoError.make({
      path: input.command,
      message: `--since (${DateTime.formatIso(since)}) is after --until (${DateTime.formatIso(until)})`
    })
  }
  return CensusSpan.make({ since, until })
})

/**
 * The window and repository a census reads, from its options: the window as `windowSpan` reads it, and `--repo` or the
 * checkout's repository.
 *
 * @category programs
 */
export const censusWindow = Effect.fn("Census.censusWindow")(function* (input: {
  readonly command: string
  readonly options: Pick<CensusOptions, "since" | "until" | "repo">
}): Effect.fn.Return<RunsQuery, RepoError, CiGitHub> {
  const github = yield* CiGitHub
  const span = yield* windowSpan(input)
  const repository = yield* O.match(input.options.repo, { onNone: () => github.repository, onSome: Effect.succeed })
  return RunsQuery.make({ repository, span })
})

/**
 * A census command's run: the window from the options (the last seven days by default), the repository from `--repo`
 * or the checkout, the census `take` reads of that window, printed by `lines` as tables or by `json` as one JSON
 * document with `--json`, then the line on its calls (on standard error with `--json`). A read that left runs for the
 * next census prints what it read instead of the census. `command` names the command in a refusal. Answers with the
 * census it printed, if it printed one.
 *
 * @category programs
 */
export const censusRun = Effect.fn("Census.censusRun")(function* <A, R>(input: {
  readonly command: string
  readonly options: CensusOptions
  readonly take: (
    query: RunsQuery
  ) => Effect.Effect<{ readonly census: O.Option<A>; readonly read: RunsWithJobs }, RepoError, R>
  readonly json: (census: A) => Effect.Effect<string, { readonly message: string }>
  readonly lines: (census: A) => ReadonlyArray<string>
}): Effect.fn.Return<O.Option<A>, RepoError, CiGitHub | R> {
  const { options } = input
  const query = yield* censusWindow({ command: input.command, options })
  const take = yield* input.take(query)
  const summary = summaryLine({ made: take.read.made, fromCache: take.read.fromCache, quota: take.read.quota })
  const say = options.json ? Console.error : Console.log
  if (O.isNone(take.census)) {
    yield* say(partialText(take.read.plan))
    yield* say(summary)
    return take.census
  }
  const printed = options.json
    ? input
        .json(take.census.value)
        .pipe(Effect.mapError((cause) => RepoError.make({ path: input.command, message: cause.message })))
    : Effect.succeed(A.join(input.lines(take.census.value), "\n"))
  const text = yield* printed
  yield* Console.log(text)
  yield* say(summary)
  return take.census
})

/**
 * `ci census`: the census of a window's runs of one workflow, printed as tables, or as one JSON document with `--json`
 * (`censusRun`). With a ceiling it names the jobs an event never started (`notStarted`), those cancelled before a step
 * began (`begunNoStep`) and those judged by their slowest run (`slowestJudged`), then fails, naming each job whose p95 is
 * over it, each event with too few runs to judge and each job no run measured (`ceilingProblems`). A read that left runs
 * for the next census is no verdict, so it fails too.
 *
 * @category programs
 */
export const census = Effect.fn("Census.census")(function* (
  options: CensusOptions & {
    readonly workflow: CensusWorkflow
    readonly ceiling: O.Option<Duration.Duration>
  }
): Effect.fn.Return<void, CheckFailed | RepoError, CiGitHub | CensusCache> {
  const printed = yield* censusRun({
    command: "ci census",
    options,
    take: ({ repository, span }) =>
      censusIn({
        query: RunsQuery.make({ repository, workflow: options.workflow, span }),
        budget: options.budget
      }),
    json: Census.FromJson.encodeEffect,
    lines: censusLines
  })
  if (O.isNone(options.ceiling)) return
  const ceiling = options.ceiling.value
  if (O.isNone(printed)) {
    return yield* RepoError.make({
      path: "ci census",
      message: "No verdict on the ceiling until every run of the window is read."
    })
  }
  const say = options.json ? Console.error : Console.log
  const named = [...notStarted(printed.value), ...begunNoStep(printed.value), ...slowestJudged(printed.value)]
  yield* Effect.forEach(named, (line) => say(line), { concurrency: 1, discard: true })
  yield* emit(err)(ceilingProblems({ census: printed.value, ceiling }))
  yield* say(`Every job's work is at or under ${secondsWord(ceiling)} s at p95 on each event that starts it.`)
})
