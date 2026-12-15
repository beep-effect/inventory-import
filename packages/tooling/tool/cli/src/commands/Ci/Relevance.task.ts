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
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { profileFacts } from "../Check/CheckProfile.command.ts"
import { unmappedRootFiles } from "../Check/CheckProfile.schema.ts"
import type { CheckRecordLine } from "../Check/CheckRecord.schema.ts"
import { HistoryRun, historyRuns } from "../Check/CheckRecord.schema.ts"
import { CheckRecorder } from "../Check/CheckRecorder.service.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import type { RunRead, WorkflowJob, WorkflowRun } from "./Census.schema.ts"
import { CensusSpan } from "./Census.schema.ts"
import { censusWindow, ghAtOnce, runsWithJobs, windowSpan } from "./Census.task.ts"
import type { CensusCache } from "./CensusCache.service.ts"
import { AttemptRef } from "./CensusCache.service.ts"
import type { PullRequestRead } from "./CensusPulls.schema.ts"
import { PullsQuery } from "./CensusPulls.schema.ts"
import { CensusPullsGitHub } from "./CensusPulls.service.ts"
import { partialText, summaryLine } from "./CensusQuota.rules.ts"
import { CiGitHub, RunsQuery } from "./CiGitHub.service.ts"
import {
  allocatedForPull,
  jobVerdict,
  pullRelevanceOf,
  relevanceLines,
  relevanceReportOf,
  runsOfPull,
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
  const github = yield* CiGitHub
  const pullsGitHub = yield* CensusPullsGitHub
  const timesService = yield* RelevanceTimes
  const now = yield* DateTime.now
  const { repository, span } = yield* censusWindow({ command: "ci relevance", options })
  const { since, until } = span
  const say = options.json ? Console.error : Console.log

  const pulls = yield* pullsGitHub.pullRequestsSince(PullsQuery.make({ repository, since }))
  const merged = A.filter(pulls, (pull) =>
    O.exists(pull.mergedAt, DateTime.between({ minimum: since, maximum: until }))
  )

  // The runs are listed from the lookback's start, so a pull request opened before the window keeps its first runs,
  // to an hour after it, so the push a merge made at its end is held.
  const listed = RunsQuery.make({
    repository,
    span: CensusSpan.make({
      since: DateTime.subtract(since, { days: options.lookback }),
      until: until.pipe(DateTime.add(afterWindow), DateTime.min(now))
    })
  })
  const choose = (runs: ReadonlyArray<WorkflowRun>) =>
    A.dedupeWith(
      A.flatMap(merged, (pull) => runsOfPull({ pull, runs, pulls })),
      (one: WorkflowRun, other: WorkflowRun) => one.id === other.id
    )
  const read = yield* runsWithJobs({ query: listed, choose, budget: options.budget })
  if (read.plan.left > 0) {
    yield* say(partialText(read.plan))
    yield* say(summaryLine({ made: read.made, fromCache: read.fromCache, quota: read.quota }))
    return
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
  const readsOf = (pull: PullRequestRead): ReadonlyArray<RunRead> =>
    A.filter(read.reads, (one) =>
      A.some(runsOfPull({ pull, runs: read.listed, pulls }), (run) => run.id === one.run.id)
    )

  // The reached jobs that keep times, of every run that was not cancelled: a cancelled run's artifacts are not whole.
  const wanted: ReadonlyArray<TimesWanted> = A.dedupeWith(
    A.flatMap(allocated, ({ pull, allocated: ids }) =>
      A.flatMap(
        A.filter(readsOf(pull), (one: RunRead) => !O.contains(one.run.conclusion, "cancelled")),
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
    (one: TimesWanted, other: TimesWanted) => one.read.run.id === other.read.run.id
  )
  const looked = yield* Effect.forEach(
    wanted,
    (want) =>
      timesService.kept(attemptOf({ repository, run: want.read.run })).pipe(Effect.map((kept) => ({ want, kept }))),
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
    remaining: read.quota.remaining,
    budget: options.budget,
    spent: read.made
  })
  if (plan.refused) return yield* RepoError.make({ path: "ci relevance", message: timesPlanText(plan) })
  const fresh = yield* Effect.forEach(
    A.take(misses, plan.reads),
    (want) =>
      timesService
        .read({
          attempt: attemptOf({ repository, run: want.read.run }),
          artifacts: want.artifacts,
          changed: want.pull.paths
        })
        .pipe(Effect.map((times) => ({ id: want.read.run.id, times }))),
    { concurrency: ghAtOnce }
  )
  const timesMade = Num.sumAll(A.map(A.take(misses, plan.reads), (want) => timesCalls(want.artifacts)))
  const after = yield* github.coreQuota
  const summary = `${summaryLine({ made: read.made + timesMade, fromCache: read.fromCache, quota: after })} Kept turbo times: ${looked.length - misses.length} runs from the cache, ${fresh.length} downloaded.`
  if (plan.left > 0) {
    yield* say(timesPlanText(plan))
    yield* say(summary)
    return
  }

  const keptTimes = A.flatMap(looked, (one) =>
    one.kept.pipe(
      O.map((times) => ({ id: one.want.read.run.id, times })),
      O.toArray
    )
  )
  const timesOf = (run: WorkflowRun): O.Option<RunTimes> =>
    pipe(
      A.findFirst(A.appendAll(keptTimes, fresh), (one) => one.id === run.id),
      O.map((one) => one.times)
    )
  const local = yield* localRelevance(span)
  const repo = yield* Repo
  const tree = yield* repo.run("git", ["ls-tree", "HEAD"])
  const rootBlobs = A.flatMap(Str.split("\n")(tree.stdout), (line) => {
    const parts = Str.split("\t")(line)
    const kind = O.flatMap(A.get(parts, 0), (meta) => A.get(Str.split(" ")(meta), 1))
    const path = A.get(parts, 1)
    return O.contains(kind, "blob") ? O.toArray(path) : A.empty<string>()
  })
  const report = relevanceReportOf({
    span,
    local,
    repoUnmappedRootFiles: unmappedRootFiles(rootBlobs),
    pulls: A.map(allocated, ({ pull, allocated: ids }) =>
      pullRelevanceOf({
        pull,
        runs: A.map(readsOf(pull), (one) => ({ read: one, times: timesOf(one.run) })),
        allocated: ids,
        table: partitions
      })
    )
  })
  if (options.json) {
    const text = yield* RelevanceReport.FromJson.encodeEffect(report).pipe(
      Effect.mapError((cause) => RepoError.make({ path: "ci relevance", message: cause.message }))
    )
    yield* Console.log(text)
  } else {
    yield* Console.log(A.join([...relevanceLines(report), "", ...localLines({ span, local: report.local })], "\n"))
  }
  yield* say(summary)
})
