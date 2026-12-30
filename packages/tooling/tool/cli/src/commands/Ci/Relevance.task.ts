/**
 * `ci relevance`'s program: reads the pull requests merged in a window and their paths through GraphQL, the runs of
 * `ci.yml` that belong to them and their jobs through `ci census`'s guarded read (its quota check, cache and
 * `--budget`), and the kept turbo times of each reached job through `RelevanceTimes`, each guarded the same way; then
 * judges every job by the plan's partition rules and every task by what turbo hashed, reads this host's local check
 * runs from its check record and the turbo summaries their worktrees kept (`RelevanceLocal.rules.ts`), and prints the
 * report (`Relevance.rules.ts`) as a table or as JSON, with the line on the calls it made. With `--local` it reads the
 * local runs alone and asks GitHub nothing. `ci relevance-weekly` makes the same report in steps, each under a limit on
 * its whole time: they share one listing of the window, and each goes on from what the ones before it kept.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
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
import type { ListedWindow } from "./Census.task.ts"
import { censusWindow, ghAgain, ghAtOnce, jobsOfListed, listedWindow, windowSpan } from "./Census.task.ts"
import type { CensusCache } from "./CensusCache.service.ts"
import { AttemptRef } from "./CensusCache.service.ts"
import type { PullRequestRead } from "./CensusPulls.schema.ts"
import { PullsQuery } from "./CensusPulls.schema.ts"
import { CensusPullsGitHub } from "./CensusPulls.service.ts"
import { summaryLine } from "./CensusQuota.rules.ts"
import type { CoreQuota } from "./CensusQuota.schema.ts"
import { CallPlan } from "./CensusQuota.schema.ts"
import { issueToComment, runAddress } from "./Ci.rules.ts"
import { RunnerLine } from "./Ci.schema.ts"
import { commentOrOpen } from "./Ci.task.ts"
import { CiGitHub, IssueRef, LabelQuery, RunsQuery } from "./CiGitHub.service.ts"
import { NightAsk, NightListing } from "./NightListing.schema.ts"
import { NightListings } from "./NightListings.service.ts"
import type { PullChanges } from "./Relevance.rules.ts"
import {
  Unfinished,
  changeOfRun,
  changesOfPull,
  exceedsRelevanceLine,
  isReportDayUtc,
  jobVerdict,
  mergesBroughtWith,
  minutesCell,
  pausedText,
  percentCell,
  pullRelevanceOf,
  relevanceIssueBody,
  relevanceIssueLabel,
  relevanceIssueTitle,
  relevanceLines,
  relevanceReportOf,
  runsByPull,
  setupApartText,
  taskReachOf,
  timesArtifactOf,
  timesCalls,
  timesPlanOf,
  timesPlanText,
  unfinishedText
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
import type { TimeLimit } from "./TimeLimit.task.ts"
import { noLimit, timeLimit } from "./TimeLimit.task.ts"
import type { TimesOfJob } from "./TimesArtifacts.task.ts"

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
  readonly within: O.Option<Duration.Duration>
  readonly lookback: number
  readonly emit: boolean
  readonly rehearse: boolean
  readonly dryRun: boolean
}

/** What is known of a window before any run's jobs are read: its pull requests, and the runs listed for them. */
interface WindowRead {
  readonly repository: string
  readonly span: CensusSpan
  readonly pulls: ReadonlyArray<PullRequestRead>
  readonly listing: ListedWindow
  /** The commit of every push run on `main`, those not ended when it was listed too. */
  readonly pushed: ReadonlyArray<string>
}

/** Input to the listing of a window: the window and its repository, and how far before it the runs are listed from. */
interface ReadWindowInput {
  readonly query: RunsQuery
  readonly budget: O.Option<number>
  readonly lookback: number
}

/** Input to the shared GitHub relevance read. */
interface ReadRelevanceInput {
  readonly window: WindowRead
  readonly budget: O.Option<number>
  readonly limit: TimeLimit
}

/** Output from reading kept times under the quota and the time: the times of every run, or the plan left unfinished. */
interface ReadTimesResult {
  readonly summary: string
  readonly partial: O.Option<CallPlan>
  readonly times: ReadonlyArray<{ readonly id: number; readonly times: RunTimes }>
}

/** Output from the shared GitHub relevance read: the report, or where the read stopped, with the line on its calls. */
interface RelevanceReadResult {
  readonly summary: string
  readonly answer: Result.Result<RelevanceReport, Unfinished>
}

/** A merged pull request with the changes its runs are judged by. */
interface PlannedPull {
  readonly pull: PullRequestRead
  readonly changes: PullChanges
}

/**
 * A run of a merged pull request whose kept times are wanted: its reached jobs that keep times, with their artifacts, and
 * the paths it is judged by.
 */
interface TimesWanted {
  readonly read: RunRead
  readonly jobs: ReadonlyArray<TimesOfJob>
  readonly changed: ReadonlyArray<string>
}

/**
 * How long before the window the pull requests are read from, so a merge that landed just before it, brought by the push
 * of the window's first merge, is among them. The runs are listed from as long before it at least, so such a merge with
 * a push run of its own is known to have one. It is longer than `broughtWithin`.
 */
const beforeWindow = { hours: 1 }

/** How long after the window a merge's push run may be made and still be read. */
const afterWindow = { hours: 1 }

/** The attempt of a run whose times are read: the one the listing gave. */
const attemptOf = (input: { readonly repository: string; readonly run: WorkflowRun }): AttemptRef =>
  AttemptRef.make({ repository: input.repository, id: input.run.id, attempt: input.run.run_attempt })

/** This checkout's workspaces and what their tasks read, as the plan has them. */
type PlanFacts = Effect.Success<ReturnType<typeof profileFacts>>

/**
 * The window's local check runs on this host, read from its check record and the turbo summaries each run's worktree
 * kept: each finished run's task time and what of it its change could not fail, with no line set.
 */
const localRelevance = Effect.fnUntraced(function* (input: {
  readonly span: CensusSpan
  readonly facts: PlanFacts
}): Effect.fn.Return<LocalRelevance, never, CheckRecorder | RelevanceTimes> {
  const { span, facts: plan } = input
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
        tasks: A.flatten(found),
        reach: taskReachOf({ changed, packages: plan.packages, taskSpecs: plan.taskSpecs })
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
): Effect.fn.Return<void, RepoError, RelevanceTimes | CheckRecorder | Repo> {
  const span = yield* windowSpan({ command: "ci relevance", options })
  const facts = yield* profileFacts()
  const local = yield* localRelevance({ span, facts })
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

/** A run's jobs the partitions given reach that keep times, with their artifacts, each artifact once. */
const reachedArtifacts = (input: {
  readonly jobs: ReadonlyArray<WorkflowJob>
  readonly allocated: ReadonlyArray<PartitionId>
}): ReadonlyArray<TimesOfJob> =>
  A.dedupeWith(
    A.flatMap(
      A.filter(
        input.jobs,
        (job: WorkflowJob) =>
          O.isSome(job.started_at) &&
          jobVerdict({ name: job.name, allocated: input.allocated, table: partitions }) === "Reached"
      ),
      (job: WorkflowJob) =>
        timesArtifactOf({ name: job.name, table: partitions }).pipe(
          O.map((artifact) => ({ job: job.name, artifact })),
          O.toArray
        )
    ),
    (one, other) => one.artifact === other.artifact
  )

/** Reached jobs' kept turbo times artifacts wanted for a set of merged pull requests. */
const wantedTimes = (input: {
  readonly planned: ReadonlyArray<PlannedPull>
  readonly readsOf: (pull: PullRequestRead) => ReadonlyArray<RunRead>
}): ReadonlyArray<TimesWanted> =>
  A.filter(
    A.flatMap(input.planned, ({ pull, changes }) =>
      A.flatMap(
        A.filter(input.readsOf(pull), (one: RunRead) => !O.contains(one.run.conclusion, "cancelled")),
        (one: RunRead): ReadonlyArray<TimesWanted> => {
          const { paths, whole, allocated } = changeOfRun({ changes, run: one.run })
          // Facts are kept for good and hold the changed paths each task read, so none are made from a list cut short.
          const jobs = whole ? reachedArtifacts({ jobs: one.jobs, allocated }) : A.empty<TimesOfJob>()
          return A.isReadonlyArrayNonEmpty(jobs) ? [{ read: one, jobs, changed: paths }] : []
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

/**
 * How many runs' turbo times are downloaded at once. A download waits on GitHub, not on the runner: four at once
 * read about thirty runs in a night's step, no more in a night than a busy day adds. Eight keep a night's four steps
 * within the 5,000 calls GitHub allows an hour.
 */
const downloadsAtOnce = 8

/** What a read of a run's kept times costs. */
const costOf = (want: TimesWanted): number =>
  timesCalls({ attempt: want.read.run.run_attempt, artifacts: want.jobs.length })

/** Reads cached or fresh turbo times up to the configured quota budget, while the time allows. */
const readKeptTimes = Effect.fn("Relevance.readKeptTimes")(function* (input: {
  readonly repository: string
  readonly wanted: ReadonlyArray<TimesWanted>
  readonly quotaRemaining: number
  readonly budget: O.Option<number>
  readonly made: number
  readonly fromCache: number
  readonly limit: TimeLimit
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
    calls: A.map(misses, costOf),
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
        cost: costOf(want),
        read: timesService.read({
          attempt: attemptOf({ repository: input.repository, run: want.read.run }),
          jobs: want.jobs,
          changed: want.changed
        })
      }).pipe(
        input.limit.run,
        Effect.map(O.flatten),
        Effect.map(O.map((times: RunTimes) => ({ id: want.read.run.id, times })))
      ),
    { concurrency: downloadsAtOnce }
  ).pipe(Effect.map(A.getSomes))
  const timesMade = yield* Ref.get(spent)
  const after = yield* github.coreQuota
  const summary = `${summaryLine({ made: input.made + timesMade, fromCache: input.fromCache, quota: after })} Kept turbo times: ${looked.length - misses.length} runs from the cache, ${fresh.length} downloaded.`
  if (fresh.length < misses.length) {
    const fields = Struct.assign(plan, { reads: fresh.length, left: misses.length - fresh.length })
    return { summary, partial: O.some(CallPlan.make(fields)), times: [] }
  }
  const keptTimes = A.flatMap(looked, (one) =>
    one.kept.pipe(
      O.map((times) => ({ id: one.want.read.run.id, times })),
      O.toArray
    )
  )
  return { summary, partial: O.none(), times: A.appendAll(keptTimes, fresh) }
})

/**
 * Lists a window: the pull requests updated since just before it began, and the runs that may belong to those merged in
 * it.
 */
const readWindow = Effect.fn("Relevance.readWindow")(function* (
  input: ReadWindowInput
): Effect.fn.Return<WindowRead, RepoError, CiGitHub | CensusPullsGitHub> {
  const pullsGitHub = yield* CensusPullsGitHub
  const github = yield* CiGitHub
  const now = yield* DateTime.now
  const { repository, span } = input.query
  const before = DateTime.subtract(span.since, beforeWindow)
  // The runs are listed from the lookback's start, so a pull request opened before the window keeps its first runs,
  // to an hour after it, so the push a merge made at its end is held.
  const query = RunsQuery.make({
    repository,
    span: CensusSpan.make({
      since: DateTime.subtract(before, { days: input.lookback }),
      until: span.until.pipe(DateTime.add(afterWindow), DateTime.min(now))
    })
  })
  // The pull requests come from GraphQL and the runs from REST, which GitHub counts apart, so both are read at once.
  const { pulls, listing, pushed } = yield* Effect.all(
    {
      pulls: pullsGitHub.pullRequestsSince(PullsQuery.make({ repository, since: before, files: "Every" })),
      listing: listedWindow({ query, budget: input.budget }),
      // The listing holds ended runs alone, and a merge whose own push still runs was brought by no other.
      pushed: github.pushedCommits(query).pipe(ghAgain)
    },
    { concurrency: 3 }
  )
  return { repository, span, pulls, listing, pushed }
})

/** The report of a window whose every run is read, with this host's local runs of it beside it. */
const judgedReport = Effect.fn("Relevance.judgedReport")(function* (input: {
  readonly span: CensusSpan
  readonly facts: PlanFacts
  readonly planned: ReadonlyArray<PlannedPull>
  readonly readsOf: (pull: PullRequestRead) => ReadonlyArray<RunRead>
  readonly times: ReadTimesResult["times"]
}): Effect.fn.Return<RelevanceReport, RepoError, CheckRecorder | RelevanceTimes | Repo> {
  const { span, facts, readsOf } = input
  const timesByRun = HashMap.fromIterable(A.map(input.times, (one) => [one.id, one.times] as const))
  const local = yield* localRelevance({ span, facts })
  const rootBlobs = yield* readRootBlobs
  return relevanceReportOf({
    span,
    local,
    repoUnmappedRootFiles: unmappedRootFiles(rootBlobs),
    pulls: A.map(input.planned, ({ pull, changes }) =>
      pullRelevanceOf({
        pull,
        runs: A.map(readsOf(pull), (one) => ({ read: one, times: HashMap.get(timesByRun, one.run.id) })),
        changes,
        table: partitions
      })
    )
  })
})

/** The changes each merged pull request's runs are judged by, over this checkout's workspaces. */
const plannedFor = (input: {
  readonly merged: ReadonlyArray<PullRequestRead>
  readonly window: WindowRead
  readonly facts: PlanFacts
}): ReadonlyArray<PlannedPull> => {
  const { facts, window } = input
  const brought = mergesBroughtWith({ runs: window.listing.runs, pulls: window.pulls, pushed: window.pushed })
  return A.map(input.merged, (pull) => ({
    pull,
    changes: changesOfPull({
      pull,
      broughtWith: HashMap.get(brought, pull.number).pipe(O.getOrElse(() => A.empty<PullRequestRead>())),
      packages: facts.packages,
      taskReads: facts.taskReads,
      taskSpecs: facts.taskSpecs,
      table: partitions
    })
  }))
}

/** Shared GitHub relevance read of a listed window, for `ci relevance` and for each step of `ci relevance-weekly`. */
const readRelevance = Effect.fn("Relevance.readRelevance")(function* (
  input: ReadRelevanceInput
): Effect.fn.Return<RelevanceReadResult, RepoError, CiGitHub | CensusCache | RelevanceTimes | CheckRecorder | Repo> {
  const { window, budget, limit } = input
  const { repository, span, pulls, listing } = window
  const merged = A.filter(pulls, (pull) =>
    O.exists(pull.mergedAt, DateTime.between({ minimum: span.since, maximum: span.until }))
  )
  const byPull = runsByPull({ runs: listing.runs, pulls })
  const runsOf = (pull: PullRequestRead) =>
    HashMap.get(byPull, pull.number).pipe(O.getOrElse(() => A.empty<WorkflowRun>()))
  const chosen = A.filter(
    A.flatMap(merged, runsOf),
    firstByRun((run: WorkflowRun) => run.id)
  )
  const read = yield* jobsOfListed({ repository, listing, chosen, budget, limit })
  const summary = summaryLine({ made: read.made, fromCache: read.fromCache, quota: read.quota })
  if (read.plan.left > 0) return { summary, answer: Result.fail(Unfinished.Jobs({ plan: read.plan })) }
  const profile = yield* limit.run(profileFacts())
  if (O.isNone(profile)) return { summary, answer: Result.fail(Unfinished.Planning()) }
  const facts = profile.value
  const planned = plannedFor({ merged, window, facts })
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
  const kept = yield* readKeptTimes({
    repository,
    wanted: wantedTimes({ planned, readsOf }),
    quotaRemaining: read.quota.remaining,
    budget,
    made: read.made,
    fromCache: read.fromCache,
    limit
  })
  if (O.isSome(kept.partial)) {
    return { summary: kept.summary, answer: Result.fail(Unfinished.Times({ plan: kept.partial.value })) }
  }
  const report = yield* limit.run(judgedReport({ span, facts, planned, readsOf, times: kept.times }))
  return { summary: kept.summary, answer: Result.fromOption(report, () => Unfinished.Judging()) }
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

/**
 * Whether the open issue already names this run, in its body or a comment. A step stopped after it wrote the issue and
 * before it kept that the report was printed leaves the next step to find it here.
 */
const saidOnIssue = Effect.fn("Relevance.saidOnIssue")(function* (input: {
  readonly repository: string
  readonly address: O.Option<string>
}): Effect.fn.Return<boolean, RepoError, CiGitHub> {
  if (O.isNone(input.address)) return false
  const github = yield* CiGitHub
  const { repository } = input
  const names = Str.includes(input.address.value)
  const open = yield* github.openWithLabel(LabelQuery.make({ repository, label: relevanceIssueLabel }))
  const issue = issueToComment(open)
  if (O.isNone(issue)) return false
  if (O.exists(issue.value.body, names)) return true
  const comments = yield* github.comments(IssueRef.make({ repository, number: issue.value.number }))
  return A.some(comments, (comment) => names(comment.body))
})

/** Formats a complete weekly report to `GITHUB_STEP_SUMMARY` and opens or updates `ci-relevance` if over the line. */
const emitWeeklyVerdict = Effect.fn("Relevance.emitWeeklyVerdict")(function* (input: {
  readonly repository: string
  readonly report: RelevanceReport
  readonly rehearse: boolean
  readonly dryRun: boolean
}): Effect.fn.Return<void, RepoError, CiGitHub | Runner> {
  const runner = yield* Runner
  const { repository } = input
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
  if (yield* saidOnIssue({ repository, address })) {
    yield* Console.log(`ci relevance-weekly: this run is already on the ${relevanceIssueLabel} issue.`)
    return
  }
  yield* commentOrOpen({ repository, label: relevanceIssueLabel, title: relevanceIssueTitle, body })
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
  const { budget, lookback } = options
  const query = yield* censusWindow({ command: "ci relevance", options })
  const window = yield* readWindow({ query, budget, lookback })
  const read = yield* readRelevance({ window, budget, limit: noLimit })
  if (Result.isFailure(read.answer)) {
    yield* say(pausedText(read.answer.failure))
    yield* say(read.summary)
    return
  }
  const report = read.answer.success
  if (options.json) {
    const text = yield* RelevanceReport.FromJson.encodeEffect(report).pipe(
      Effect.mapError((cause) => RepoError.make({ path: "ci relevance", message: cause.message }))
    )
    yield* Console.log(text)
  } else {
    yield* Console.log(
      A.join([...relevanceLines(report), "", ...localLines({ span: query.span, local: report.local })], "\n")
    )
  }
  yield* say(read.summary)
})

/** What a step of the weekly report is asked, from its options and the environment the workflow gives it. */
interface WeeklyAsk {
  readonly since: O.Option<DateTime.Utc>
  readonly until: O.Option<DateTime.Utc>
  readonly repo: O.Option<string>
  readonly rehearse: boolean
  readonly run: O.Option<string>
}

/** The options of a weekly step, each left out filled from the environment. */
const weeklyAsk = Effect.fn("Relevance.weeklyAsk")(function* (
  options: RelevanceWeeklyOptions
): Effect.fn.Return<WeeklyAsk, RepoError> {
  const envSince = yield* optionalEnvDate("RELEVANCE_SINCE")
  const envUntil = yield* optionalEnvDate("RELEVANCE_UNTIL")
  const envRepo = yield* setVariable("GITHUB_REPOSITORY")
  const envRehearse = yield* setVariable("REHEARSE_RELEVANCE")
  const run = yield* setVariable("GITHUB_RUN_ID")
  return {
    since: options.since.pipe(O.orElse(() => envSince)),
    until: options.until.pipe(O.orElse(() => envUntil)),
    repo: options.repo.pipe(O.orElse(() => envRepo)),
    rehearse: options.rehearse || O.contains(envRehearse, "true"),
    run
  }
})

/** The night a step belongs to: the listing its steps share, asked for by the run and the window; none outside a run. */
interface Night {
  readonly ask: O.Option<NightAsk>
  readonly kept: O.Option<NightListing>
}

/** Reads the listing a step of this night kept before; none outside a workflow run. */
const nightOf = Effect.fn("Relevance.nightOf")(function* (input: {
  readonly asked: WeeklyAsk
  readonly repository: string
  readonly lookback: number
}): Effect.fn.Return<Night, never, NightListings> {
  const { asked, repository, lookback } = input
  if (O.isNone(asked.run)) return { ask: O.none(), kept: O.none() }
  const listings = yield* NightListings
  const ask = NightAsk.make({ run: asked.run.value, repository, since: asked.since, until: asked.until, lookback })
  const kept = yield* listings.kept(ask)
  return { ask: O.some(ask), kept }
})

/** Keeps what the night's steps share, when the step belongs to one. */
const keepNight = Effect.fn("Relevance.keepNight")(function* (input: {
  readonly night: Night
  readonly window: WindowRead
  readonly printed: boolean
}): Effect.fn.Return<void, never, NightListings> {
  if (O.isNone(input.night.ask)) return
  const listings = yield* NightListings
  const { span, pulls, listing, pushed } = input.window
  const ask = input.night.ask.value
  yield* listings.keep(NightListing.make({ ask, span, pulls, runs: listing.runs, pushed, printed: input.printed }))
})

/** The window of a step: the night's, with no call to GitHub, when a step before it listed one; else listed and kept. */
const weeklyWindow = Effect.fn("Relevance.weeklyWindow")(function* (input: {
  readonly night: Night
  readonly read: ReadWindowInput
  readonly quota: CoreQuota
}): Effect.fn.Return<WindowRead, RepoError, CiGitHub | CensusPullsGitHub | NightListings> {
  const { night, quota } = input
  if (O.isSome(night.kept)) {
    const { span, pulls, runs, pushed } = night.kept.value
    return { repository: input.read.query.repository, span, pulls, pushed, listing: { runs, calls: 0, quota } }
  }
  const window = yield* readWindow(input.read)
  yield* keepNight({ night, window, printed: false })
  return window
})

/** Says in the log and the step's summary that a step ended with no report, and how many runs are left. */
const sayUnfinished = Effect.fn("Relevance.sayUnfinished")(function* (input: {
  readonly unfinished: Unfinished
  readonly summary: O.Option<string>
}): Effect.fn.Return<void, RepoError, Runner> {
  const runner = yield* Runner
  const lines = A.prepend(O.toArray(input.summary), unfinishedText(input.unfinished))
  yield* Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })
  yield* runner.summary(`### Weekly CI relevance: unfinished after this step\n\n${A.join(lines, "\n\n")}\n`)
})

/** Tells the workflow, by the step's output `report`, that this night's report was printed. */
const sayPrinted = Effect.fn("Relevance.sayPrinted")(function* (): Effect.fn.Return<void, RepoError, Runner> {
  const runner = yield* Runner
  yield* runner.output([RunnerLine.cases.Plain.make({ name: "report", value: "printed" })])
})

/** Prints a finished report, and writes the issue on a report day or a rehearsal. */
const printWeekly = Effect.fn("Relevance.printWeekly")(function* (input: {
  readonly repository: string
  readonly report: RelevanceReport
  readonly summary: string
  readonly rehearse: boolean
  readonly emit: boolean
  readonly dryRun: boolean
}): Effect.fn.Return<void, RepoError, CiGitHub | Runner> {
  const runner = yield* Runner
  const { repository, report, summary, rehearse, dryRun } = input
  yield* Console.log(A.join(relevanceLines(report), "\n"))
  yield* Console.log(summary)
  if (input.emit) return yield* emitWeeklyVerdict({ repository, report, rehearse, dryRun })
  const median = O.match(report.documents.p50, { onNone: () => "-", onSome: minutesCell })
  yield* runner.summary(
    `### Weekly CI relevance\n\nEvery run is read; Monday's run evaluates the weekly issue line.\n\n- Share irrelevant: ${percentCell(report.totals.share)}\n- ${setupApartText(report.totals)}\n- Documents-only median: ${median} min\n\n${summary}\n`
  )
  yield* Console.log("ci relevance-weekly: skipping issue check until Monday UTC (pass --emit to run now).")
})

/**
 * `ci relevance-weekly`: one step of the weekly report. It goes on from what the steps before it kept, reads while its
 * time lasts, and prints the report once every run of the window is read.
 *
 * **Details**
 *
 * The first step of a workflow run lists the window and keeps the listing under the run and the window asked for; the
 * steps after it read that listing, so every step reports on the same window. A step may make half of the calls to
 * GitHub that remain when it starts. The step that finds every run read prints the report, writes
 * `GITHUB_STEP_SUMMARY`, and on Monday UTC (or when `--emit` or `--rehearse` is set) opens or comments on the open
 * `ci-relevance` issue whenever the irrelevant share exceeds 10% or the documents-only median exceeds 5 billed
 * minutes; it then marks the night's listing as printed, and the steps after it end at once. The step's output
 * `report` is `printed` from then on, and is not set by a step that ends with no report.
 *
 * @category programs
 */
export const relevanceWeekly = Effect.fn("Relevance.relevanceWeekly")(function* (
  options: RelevanceWeeklyOptions
): Effect.fn.Return<
  void,
  RepoError,
  CiGitHub | CensusCache | CensusPullsGitHub | NightListings | RelevanceTimes | CheckRecorder | Repo | Runner
> {
  const { lookback } = options
  const limit = yield* O.match(options.within, { onNone: () => Effect.succeed(noLimit), onSome: timeLimit })
  const now = yield* DateTime.now
  const asked = yield* weeklyAsk(options)
  const query = yield* censusWindow({ command: "ci relevance-weekly", options: asked })
  const { repository } = query
  const night = yield* nightOf({ asked, repository, lookback })
  if (O.exists(night.kept, (kept) => kept.printed)) {
    yield* Console.log("ci relevance-weekly: a step before this one printed this run's report; nothing is left to do.")
    return yield* sayPrinted()
  }
  const github = yield* CiGitHub
  const quota = yield* github.coreQuota.pipe(ghAgain)
  const budget = O.some(Math.floor(quota.remaining / 2))
  const window = yield* weeklyWindow({ night, read: { query, budget, lookback }, quota }).pipe(limit.run)
  if (O.isNone(window)) return yield* sayUnfinished({ unfinished: Unfinished.Listing(), summary: O.none() })
  const read = yield* readRelevance({ window: window.value, budget, limit })
  if (Result.isFailure(read.answer)) {
    return yield* sayUnfinished({ unfinished: read.answer.failure, summary: O.some(read.summary) })
  }
  yield* printWeekly({
    repository,
    report: read.answer.success,
    summary: read.summary,
    rehearse: asked.rehearse,
    emit: options.emit || asked.rehearse || isReportDayUtc(now),
    dryRun: options.dryRun
  })
  yield* keepNight({ night, window: window.value, printed: true })
  yield* sayPrinted()
})
