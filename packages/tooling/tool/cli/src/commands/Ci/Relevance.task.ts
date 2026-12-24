/**
 * `ci relevance`'s program: reads the pull requests merged in a window and their paths through GraphQL, the runs of
 * `ci.yml` that belong to them and their jobs through `ci census`'s guarded read (its quota check, cache and
 * `--budget`), and the kept turbo times of each reached job through `RelevanceTimes`, each guarded the same way; then
 * judges every job by the plan's partition rules and every task by what turbo hashed, reads this host's local check
 * runs from its check record and the turbo summaries their worktrees kept (`RelevanceLocal.rules.ts`), and prints the
 * report (`Relevance.rules.ts`) as a table or as JSON, with the line on the calls it made. With `--local` it reads the
 * local runs alone and asks GitHub nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { profileFacts } from "../Check/CheckProfile.command.ts"
import { unmappedRootFiles } from "../Check/CheckProfile.schema.ts"
import type { CheckRecordLine } from "../Check/CheckRecord.schema.ts"
import { HistoryRun, historyRuns } from "../Check/CheckRecord.schema.ts"
import { CheckRecorder } from "../Check/CheckRecorder.service.ts"
import type { PartitionId } from "../Check/CiPartition.schema.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import { setVariable } from "../Check/HostBudget.service.ts"
import type { RunRead, WorkflowJob, WorkflowRun } from "./Census.schema.ts"
import { CensusSpan } from "./Census.schema.ts"
import { censusWindow, ghAtOnce, runsWithJobs, windowSpan } from "./Census.task.ts"
import type { CensusCache } from "./CensusCache.service.ts"
import { AttemptRef } from "./CensusCache.service.ts"
import type { PullRequestRead } from "./CensusPulls.schema.ts"
import { PullsQuery } from "./CensusPulls.schema.ts"
import { CensusPullsGitHub } from "./CensusPulls.service.ts"
import { partialText, summaryLine } from "./CensusQuota.rules.ts"
import { CallPlan } from "./CensusQuota.schema.ts"
import { runAddress } from "./Ci.rules.ts"
import { commentOrOpen } from "./Ci.task.ts"
import { CiGitHub, RunsQuery } from "./CiGitHub.service.ts"
import {
  allocatedForPull,
  exceedsRelevanceLine,
  isReportDayUtc,
  jobVerdict,
  minutesCell,
  percentCell,
  pullRelevanceOf,
  relevanceIssueBody,
  relevanceIssueLabel,
  relevanceIssueTitle,
  relevanceLines,
  relevanceReportOf,
  runsByPull,
  timesArtifactOf,
  timesCalls,
  timesPlanOf,
  timesPlanText
} from "./Relevance.rules.ts"
import type { KeptSummary, LocalRelevance, LocalRunRelevance, RunTimes } from "./Relevance.schema.ts"
import { LocalReport, RelevanceReport } from "./Relevance.schema.ts"
import {
  localLines,
  localPathsOf,
  localRelevanceOf,
  localRunOf,
  localRunsIn,
  ownWork,
  summariesByRun
} from "./RelevanceLocal.rules.ts"
import { RelevanceTimes } from "./RelevanceTimes.service.ts"
import { Runner } from "./Runner.service.ts"

/** What `ci relevance` is given on its command line. */
interface RelevanceOptions {
  readonly since: O.Option<DateTime.Utc>
  readonly until: O.Option<DateTime.Utc>
  readonly repo: O.Option<string>
  readonly budget: O.Option<number>
  readonly lookback: number
  readonly json: boolean
  readonly local: boolean
}

/** What `ci relevance-weekly` is given on its command line. */
interface RelevanceWeeklyOptions {
  readonly since: O.Option<DateTime.Utc>
  readonly until: O.Option<DateTime.Utc>
  readonly repo: O.Option<string>
  readonly budget: number
  readonly lookback: number
  readonly emit: boolean
  readonly rehearse: boolean
  readonly dryRun: boolean
}

/** Input to the shared GitHub relevance read. */
interface ReadRelevanceInput {
  readonly command: string
  readonly since: O.Option<DateTime.Utc>
  readonly until: O.Option<DateTime.Utc>
  readonly repo: O.Option<string>
  readonly budget: O.Option<number>
  readonly lookback: number
}

/** Output from reading kept times under quota budget. */
interface ReadTimesResult {
  readonly summary: string
  readonly partial: O.Option<string>
  readonly times: ReadonlyArray<{ readonly id: number; readonly times: RunTimes }>
}

/** Output from the shared GitHub relevance read, complete or paused under a budget. */
interface RelevanceReadResult {
  readonly repository: string
  readonly span: CensusSpan
  readonly summary: string
  readonly report: O.Option<RelevanceReport>
  readonly partial: O.Option<string>
}

/** A run of a merged pull request whose kept times are wanted: the artifacts of its reached jobs that keep times. */
interface TimesWanted {
  readonly pull: PullRequestRead
  readonly read: RunRead
  readonly artifacts: ReadonlyArray<string>
}

/** How long after the window a merge's push run may be made and still be read. */
const afterWindow = { hours: 1 }

/** The attempt of a run whose times are read: the one the listing gave. */
const attemptOf = (input: { readonly repository: string; readonly run: WorkflowRun }): AttemptRef =>
  AttemptRef.make({ repository: input.repository, id: input.run.id, attempt: input.run.run_attempt })

/**
 * The window's local check runs on this host, read from its check record and the turbo summaries each run's worktree
 * kept: each finished run's task time and what of it its change could not fail, with no line set.
 */
const localRelevance = Effect.fnUntraced(function* (
  span: CensusSpan
): Effect.fn.Return<LocalRelevance, never, CheckRecorder | RelevanceTimes> {
  const recorder = yield* CheckRecorder
  const timesService = yield* RelevanceTimes
  const read = yield* recorder.lines
  const all = historyRuns({ lines: read.lines, alive: () => false })
  const inWindow = localRunsIn({ runs: all, span })
  const ended = A.filter(inWindow, HistoryRun.guards.Finished)
  const finished = A.filter(ended, ownWork)
  // A push's step takes its push's paths; the push is looked for among every run, as it may start before the window.
  const pushes = A.filter(all, HistoryRun.guards.Finished)
  // Resolve summary ownership across all finished workstation runs before window filtering.
  const allOwnFinished = A.filter(pushes, (run) => !run.started.ci && ownWork(run))
  const coveredOf = (id: string): CheckRecordLine.Ended["covered"] =>
    pipe(
      A.findFirst(pushes, (run) => run.started.id === id),
      O.flatMap((run) => run.ended.covered)
    )
  const worktrees = A.dedupe(
    A.map(
      A.filter(finished, (run) => A.isReadonlyArrayNonEmpty(run.ended.turbo)),
      (run) => run.started.worktree
    )
  )
  const listed = yield* Effect.forEach(worktrees, timesService.summaries, { concurrency: 1 })
  const kept = A.flatten(listed)
  const byRun = summariesByRun({ runs: allOwnFinished, kept })
  const runs = yield* Effect.forEach(
    finished,
    Effect.fnUntraced(function* (run: HistoryRun.Finished): Effect.fn.Return<LocalRunRelevance, never, RelevanceTimes> {
      const { paths, covered } = localPathsOf({ run, covered: coveredOf })
      const changed = O.match(covered, { onNone: () => A.empty<string>(), onSome: (some) => some.paths })
      const facts = yield* Effect.forEach(
        byRun.pipe(
          HashMap.get(run.started.id),
          O.getOrElse(() => A.empty<KeptSummary>())
        ),
        (summary) => timesService.local({ file: summary.file, changed }),
        { concurrency: 1 }
      )
      const found = A.getSomes(facts)
      return localRunOf({
        run,
        paths,
        pathCount: O.match(covered, { onNone: () => 0, onSome: (some) => some.count }),
        timesFound: found.length,
        tasks: A.flatten(found)
      })
    }),
    { concurrency: 1 }
  )
  return localRelevanceOf({
    file: read.file,
    runs,
    finished: ended.length,
    pushes: ended.length - finished.length,
    notEnded: inWindow.length - ended.length
  })
})

/** The local half alone: the host's record and its worktrees' summaries, with no call to GitHub. */
const localAlone = Effect.fn("Relevance.localAlone")(function* (
  options: RelevanceOptions
): Effect.fn.Return<void, RepoError, RelevanceTimes | CheckRecorder> {
  const span = yield* windowSpan({ command: "ci relevance", options })
  const local = yield* localRelevance(span)
  if (!options.json) return yield* Console.log(A.join(localLines({ span, local }), "\n"))
  const text = yield* LocalReport.FromJson.encodeEffect(LocalReport.make({ span, local })).pipe(
    Effect.mapError((cause) => RepoError.make({ path: "ci relevance", message: cause.message }))
  )
  return yield* Console.log(text)
})

// Keep the first listed attempt of each id, including when listing pages overlap.
const firstByRun = <Value>(idOf: (value: Value) => number) => {
  let seen = HashSet.empty<number>()
  return (value: Value) => {
    const id = idOf(value)
    if (HashSet.has(seen, id)) return false
    seen = HashSet.add(seen, id)
    return true
  }
}

/** Reached jobs' kept turbo times artifacts wanted for a set of merged pull requests. */
const wantedTimes = (input: {
  readonly allocated: ReadonlyArray<{ readonly pull: PullRequestRead; readonly allocated: ReadonlyArray<PartitionId> }>
  readonly readsOf: (pull: PullRequestRead) => ReadonlyArray<RunRead>
}): ReadonlyArray<TimesWanted> =>
  A.filter(
    A.flatMap(input.allocated, ({ pull, allocated: ids }) =>
      A.flatMap(
        A.filter(input.readsOf(pull), (one: RunRead) => !O.contains(one.run.conclusion, "cancelled")),
        (one: RunRead): ReadonlyArray<TimesWanted> => {
          const artifacts = A.dedupe(
            A.flatMap(
              A.filter(
                one.jobs,
                (job: WorkflowJob) =>
                  O.isSome(job.started_at) &&
                  jobVerdict({ name: job.name, allocated: ids, table: partitions }) === "Reached"
              ),
              (job: WorkflowJob) => O.toArray(timesArtifactOf({ name: job.name, table: partitions }))
            )
          )
          return A.isReadonlyArrayNonEmpty(artifacts)
            ? A.of<TimesWanted>({ pull, read: one, artifacts })
            : A.empty<TimesWanted>()
        }
      )
    ),
    firstByRun((one: TimesWanted) => one.read.run.id)
  )

/** Root blobs tracked at `HEAD` in git. */
const readRootBlobs: Effect.Effect<ReadonlyArray<string>, RepoError, Repo> = Effect.gen(function* () {
  const repo = yield* Repo
  const tree = yield* repo.run("git", ["ls-tree", "HEAD"])
  return A.flatMap(Str.split("\n")(tree.stdout), (line) => {
    const parts = Str.split("\t")(line)
    const kind = O.flatMap(A.get(parts, 0), (meta) => A.get(Str.split(" ")(meta), 1))
    const path = A.get(parts, 1)
    return O.contains(kind, "blob") ? O.toArray(path) : A.empty<string>()
  })
})

const transientDownload = (failure: RepoError) =>
  failure.path === "gh" &&
  !/\b403\b/.test(failure.message) &&
  /HTTP (?:502|503|504)\b|error connecting to |connection reset by peer|i\/o timeout|TLS handshake timeout/i.test(
    failure.message
  )

/**
 * Download one run's task times, reserving its calls from the shared budget before each attempt.
 *
 * **Details**
 *
 * A temporary network or gateway failure gets at most two retries. Each attempt starts with
 * a fresh download directory. An exhausted budget leaves the run for the next report.
 *
 * @category programs
 */
export const budgetedDownload = (input: {
  readonly read: Effect.Effect<RunTimes, RepoError>
  readonly spent: Ref.Ref<number>
  readonly allowed: number
  readonly cost: number
}): Effect.Effect<O.Option<RunTimes>, RepoError> =>
  Ref.modify(input.spent, (spent): readonly [boolean, number] =>
    spent + input.cost <= input.allowed ? [true, spent + input.cost] : [false, spent]
  ).pipe(
    Effect.flatMap((reserved) => (reserved ? Effect.asSome(input.read) : Effect.succeed(O.none<RunTimes>()))),
    Effect.retry({ times: 2, schedule: Schedule.exponential("1 second"), while: transientDownload })
  )

/** Reads cached or fresh turbo times up to the configured quota budget. */
const readKeptTimes = Effect.fn("Relevance.readKeptTimes")(function* (input: {
  readonly repository: string
  readonly wanted: ReadonlyArray<TimesWanted>
  readonly quotaRemaining: number
  readonly budget: O.Option<number>
  readonly made: number
  readonly fromCache: number
}): Effect.fn.Return<ReadTimesResult, RepoError, CiGitHub | RelevanceTimes> {
  const github = yield* CiGitHub
  const timesService = yield* RelevanceTimes
  const looked = yield* Effect.forEach(
    input.wanted,
    (want) =>
      timesService
        .kept(attemptOf({ repository: input.repository, run: want.read.run }))
        .pipe(Effect.map((kept) => ({ want, kept }))),
    { concurrency: ghAtOnce }
  )
  const misses = pipe(
    looked,
    A.filter((one) => O.isNone(one.kept)),
    A.map((one) => one.want),
    A.sort(Order.mapInput(DateTime.Order, (want: TimesWanted) => want.read.run.created_at))
  )
  const plan = timesPlanOf({
    calls: A.map(misses, (want) => timesCalls(want.artifacts)),
    remaining: input.quotaRemaining,
    budget: input.budget,
    spent: input.made
  })
  if (plan.refused) return yield* RepoError.make({ path: "ci relevance", message: timesPlanText(plan) })
  const spent = yield* Ref.make(0)
  const fresh = yield* Effect.forEach(
    A.take(misses, plan.reads),
    (want) =>
      budgetedDownload({
        spent,
        allowed: plan.allowed,
        cost: timesCalls(want.artifacts),
        read: timesService.read({
          attempt: attemptOf({ repository: input.repository, run: want.read.run }),
          artifacts: want.artifacts,
          changed: want.pull.paths
        })
      }).pipe(Effect.map(O.map((times: RunTimes) => ({ id: want.read.run.id, times })))),
    { concurrency: ghAtOnce }
  ).pipe(Effect.map(A.getSomes))
  const timesMade = yield* Ref.get(spent)
  const after = yield* github.coreQuota
  const summary = `${summaryLine({ made: input.made + timesMade, fromCache: input.fromCache, quota: after })} Kept turbo times: ${looked.length - misses.length} runs from the cache, ${fresh.length} downloaded.`
  if (fresh.length < misses.length) {
    const fields = Struct.assign(plan, { reads: fresh.length, left: misses.length - fresh.length })
    const actual = CallPlan.make(fields)
    return { summary, partial: O.some(timesPlanText(actual)), times: [] }
  }
  const keptTimes = A.flatMap(looked, (one) =>
    one.kept.pipe(
      O.map((times) => ({ id: one.want.read.run.id, times })),
      O.toArray
    )
  )
  return { summary, partial: O.none(), times: A.appendAll(keptTimes, fresh) }
})

/** Shared GitHub relevance read supporting both `ci relevance` and incremental `ci relevance-weekly`. */
const readRelevance = Effect.fn("Relevance.readRelevance")(function* (
  input: ReadRelevanceInput
): Effect.fn.Return<
  RelevanceReadResult,
  RepoError,
  CiGitHub | CensusCache | CensusPullsGitHub | RelevanceTimes | CheckRecorder | Repo
> {
  const pullsGitHub = yield* CensusPullsGitHub
  const now = yield* DateTime.now
  const { repository, span } = yield* censusWindow({ command: input.command, options: input })
  const { since, until } = span
  const pulls = yield* pullsGitHub.pullRequestsSince(PullsQuery.make({ repository, since }))
  const merged = A.filter(pulls, (pull) =>
    O.exists(pull.mergedAt, DateTime.between({ minimum: since, maximum: until }))
  )
  // The runs are listed from the lookback's start, so a pull request opened before the window keeps its first runs,
  // to an hour after it, so the push a merge made at its end is held.
  const listed = RunsQuery.make({
    repository,
    span: CensusSpan.make({
      since: DateTime.subtract(since, { days: input.lookback }),
      until: until.pipe(DateTime.add(afterWindow), DateTime.min(now))
    })
  })
  // The census calls choose once with the complete listing, before looking up jobs.
  let byPull = HashMap.empty<number, ReadonlyArray<WorkflowRun>>()
  const runsOf = (pull: PullRequestRead) =>
    HashMap.get(byPull, pull.number).pipe(O.getOrElse(() => A.empty<WorkflowRun>()))
  const choose = (runs: ReadonlyArray<WorkflowRun>) => {
    byPull = runsByPull({ runs, pulls })
    return A.filter(
      A.flatMap(merged, runsOf),
      firstByRun((run: WorkflowRun) => run.id)
    )
  }
  const read = yield* runsWithJobs({ query: listed, choose, budget: input.budget })
  if (read.plan.left > 0) {
    return {
      repository,
      span,
      summary: summaryLine({ made: read.made, fromCache: read.fromCache, quota: read.quota }),
      report: O.none(),
      partial: O.some(partialText(read.plan))
    }
  }
  const facts = yield* profileFacts()
  const allocated = A.map(merged, (pull) => ({
    pull,
    allocated: allocatedForPull({
      pull,
      packages: facts.packages,
      taskReads: facts.taskReads,
      taskSpecs: facts.taskSpecs,
      table: partitions
    })
  }))
  const byRun = HashMap.fromIterable(A.map(read.reads, (one, position) => [one.run.id, { one, position }] as const))
  const readsOf = (pull: PullRequestRead): ReadonlyArray<RunRead> =>
    pipe(
      runsOf(pull),
      A.map((run) => run.id),
      A.dedupe,
      A.flatMap((id) => byRun.pipe(HashMap.get(id), O.toArray)),
      A.sort(Order.mapInput(Num.Order, (entry: { readonly position: number }) => entry.position)),
      A.map((entry) => entry.one)
    )
  const timesResult = yield* readKeptTimes({
    repository,
    wanted: wantedTimes({ allocated, readsOf }),
    quotaRemaining: read.quota.remaining,
    budget: input.budget,
    made: read.made,
    fromCache: read.fromCache
  })
  if (O.isSome(timesResult.partial)) {
    return { repository, span, summary: timesResult.summary, report: O.none(), partial: timesResult.partial }
  }
  const timesByRun = HashMap.fromIterable(A.map(timesResult.times, (one) => [one.id, one.times] as const))
  const local = yield* localRelevance(span)
  const rootBlobs = yield* readRootBlobs
  const report = relevanceReportOf({
    span,
    local,
    repoUnmappedRootFiles: unmappedRootFiles(rootBlobs),
    pulls: A.map(allocated, ({ pull, allocated: ids }) =>
      pullRelevanceOf({
        pull,
        runs: A.map(readsOf(pull), (one) => ({ read: one, times: HashMap.get(timesByRun, one.run.id) })),
        allocated: ids,
        table: partitions
      })
    )
  })
  return { repository, span, summary: timesResult.summary, report: O.some(report), partial: O.none() }
})

const decodeUtcDate = S.decodeUnknownEffect(S.DateTimeUtcFromString)

/** Trimmed optional ISO 8601 instant env var, failing under the variable name on invalid input. */
const optionalEnvDate = Effect.fn("Relevance.optionalEnvDate")(function* (
  name: string
): Effect.fn.Return<O.Option<DateTime.Utc>, RepoError> {
  const raw = yield* setVariable(name)
  const trimmed = raw.pipe(O.map(Str.trim), O.filter(Str.isNonEmpty))
  if (O.isNone(trimmed)) return O.none()
  const parsed = yield* decodeUtcDate(trimmed.value).pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path: name, message: `${name} is not an ISO 8601 instant: ${cause.message}` })
    )
  )
  return O.some(parsed)
})

/** GitHub Actions run address when invoked inside a workflow run. */
const optionalRunAddress: Effect.Effect<O.Option<string>> = Effect.all(
  {
    server: setVariable("GITHUB_SERVER_URL"),
    repository: setVariable("GITHUB_REPOSITORY"),
    runId: setVariable("GITHUB_RUN_ID")
  },
  { concurrency: 1 }
).pipe(Effect.map((parts) => O.all(parts).pipe(O.map(runAddress))))

/** Formats a complete weekly report to `GITHUB_STEP_SUMMARY` and opens or updates `ci-relevance` if over the line. */
const emitWeeklyVerdict = Effect.fn("Relevance.emitWeeklyVerdict")(function* (input: {
  readonly repository: string
  readonly report: RelevanceReport
  readonly rehearse: boolean
  readonly dryRun: boolean
}): Effect.fn.Return<void, RepoError, CiGitHub | Runner> {
  const runner = yield* Runner
  const address = yield* optionalRunAddress
  const body = relevanceIssueBody({ report: input.report, address, rehearse: input.rehearse })
  yield* runner.summary(`### Weekly CI relevance\n\n${body}\n`)
  const trigger = exceedsRelevanceLine(input.report) || input.rehearse
  if (!trigger) {
    yield* Console.log(
      "ci relevance-weekly: within the 10% irrelevant share and 5-minute documents median lines; no issue opened."
    )
    return
  }
  if (input.dryRun) {
    yield* Console.log("ci relevance-weekly: over the line (--dry-run; no issue written).")
    return
  }
  yield* commentOrOpen({
    repository: input.repository,
    label: relevanceIssueLabel,
    title: relevanceIssueTitle,
    body
  })
  yield* Console.log(`ci relevance-weekly: opened or commented on the ${relevanceIssueLabel} issue.`)
})

/**
 * `ci relevance`: the window from the options (the last seven days by default), the repository from `--repo` or the
 * checkout, the report printed as a table, or as one JSON document with `--json`, then the line on its calls (on
 * standard error with `--json`). A read that left runs for the next report prints what it read instead.
 *
 * @category programs
 */
export const relevance = Effect.fn("Relevance.relevance")(function* (
  options: RelevanceOptions
): Effect.fn.Return<
  void,
  RepoError,
  CiGitHub | CensusCache | CensusPullsGitHub | RelevanceTimes | CheckRecorder | Repo
> {
  if (options.local) return yield* localAlone(options)
  const say = options.json ? Console.error : Console.log
  const read = yield* readRelevance({
    command: "ci relevance",
    since: options.since,
    until: options.until,
    repo: options.repo,
    budget: options.budget,
    lookback: options.lookback
  })
  if (O.isNone(read.report)) {
    if (O.isSome(read.partial)) yield* say(read.partial.value)
    yield* say(read.summary)
    return
  }
  const report = read.report.value
  if (options.json) {
    const text = yield* RelevanceReport.FromJson.encodeEffect(report).pipe(
      Effect.mapError((cause) => RepoError.make({ path: "ci relevance", message: cause.message }))
    )
    yield* Console.log(text)
  } else {
    yield* Console.log(
      A.join([...relevanceLines(report), "", ...localLines({ span: read.span, local: report.local })], "\n")
    )
  }
  yield* say(read.summary)
})

/**
 * `ci relevance-weekly`: warms the census and kept-times caches incrementally under `--budget`, prints the report once
 * the window is complete, writes `GITHUB_STEP_SUMMARY`, and on Monday UTC (or when `--emit` or `--rehearse` is set)
 * opens or comments on the open `ci-relevance` issue whenever the irrelevant share exceeds 10% or the documents-only
 * median exceeds 5 billed minutes.
 *
 * @category programs
 */
export const relevanceWeekly = Effect.fn("Relevance.relevanceWeekly")(function* (
  options: RelevanceWeeklyOptions
): Effect.fn.Return<
  void,
  RepoError,
  CiGitHub | CensusCache | CensusPullsGitHub | RelevanceTimes | CheckRecorder | Repo | Runner
> {
  const runner = yield* Runner
  const envSince = yield* optionalEnvDate("RELEVANCE_SINCE")
  const envUntil = yield* optionalEnvDate("RELEVANCE_UNTIL")
  const envRepo = yield* setVariable("GITHUB_REPOSITORY")
  const envRehearse = yield* setVariable("REHEARSE_RELEVANCE")
  const since = options.since.pipe(O.orElse(() => envSince))
  const until = options.until.pipe(O.orElse(() => envUntil))
  const repo = options.repo.pipe(O.orElse(() => envRepo))
  const rehearse = options.rehearse || O.contains(envRehearse, "true")
  const now = yield* DateTime.now
  const shouldEmit = options.emit || rehearse || isReportDayUtc(now)

  const read = yield* readRelevance({
    command: "ci relevance-weekly",
    since,
    until,
    repo,
    budget: O.some(options.budget),
    lookback: options.lookback
  })
  if (O.isNone(read.report)) {
    const warmNote = O.getOrElse(read.partial, () => "")
    if (Str.isNonEmpty(warmNote)) yield* Console.log(warmNote)
    yield* Console.log(read.summary)
    yield* runner.summary(`### Weekly CI relevance\n\nWarming cache: ${warmNote}\n\n${read.summary}\n`)
    return
  }
  const report = read.report.value
  yield* Console.log(A.join(relevanceLines(report), "\n"))
  yield* Console.log(read.summary)
  if (!shouldEmit) {
    const median = O.match(report.documents.p50, { onNone: () => "-", onSome: minutesCell })
    yield* runner.summary(
      `### Weekly CI relevance\n\nCache is warm; Monday's run evaluates the weekly issue line.\n\n- Share irrelevant: ${percentCell(report.totals.share)}\n- Documents-only median: ${median} min\n\n${read.summary}\n`
    )
    yield* Console.log(
      "ci relevance-weekly: cache warm; skipping issue check until Monday UTC (pass --emit to run now)."
    )
    return
  }
  yield* emitWeeklyVerdict({ repository: read.repository, report, rehearse, dryRun: options.dryRun })
})
