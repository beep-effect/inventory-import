/**
 * `ci relevance`'s program: reads the pull requests merged in a window and their paths through GraphQL, the runs of
 * `ci.yml` that belong to them and their jobs through `ci census`'s guarded read (its quota check, cache and
 * `--budget`), and the kept turbo times of each reached job through `RelevanceTimes`, each guarded the same way; then
 * judges every job by the plan's partition rules and every task by what turbo hashed, and prints the report
 * (`Relevance.rules.ts`) as a table or as JSON, with the line on the calls it made.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import { profileFacts } from "../Check/CheckProfile.command.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import type { RunRead, WorkflowJob, WorkflowRun } from "./Census.schema.ts"
import { CensusSpan } from "./Census.schema.ts"
import { ghAtOnce, runsWithJobs } from "./Census.task.ts"
import type { CensusCache } from "./CensusCache.service.ts"
import { AttemptRef } from "./CensusCache.service.ts"
import type { PullRequestRead } from "./CensusPulls.schema.ts"
import { PullsQuery } from "./CensusPulls.schema.ts"
import { CensusPullsGitHub } from "./CensusPulls.service.ts"
import { partialText, summaryLine } from "./CensusQuota.rules.ts"
import { CiGitHub, RunsQuery } from "./CiGitHub.service.ts"
import {
  allocatedFor,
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
import type { RunTimes } from "./Relevance.schema.ts"
import { RelevanceReport } from "./Relevance.schema.ts"
import { RelevanceTimes } from "./RelevanceTimes.service.ts"

/** What `ci relevance` is given on its command line. */
interface RelevanceOptions {
  readonly since: O.Option<DateTime.Utc>
  readonly until: O.Option<DateTime.Utc>
  readonly repo: O.Option<string>
  readonly budget: O.Option<number>
  readonly lookback: number
  readonly json: boolean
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
 * `ci relevance`: the window from the options (the last seven days by default), the repository from `--repo` or the
 * checkout, the report printed as a table, or as one JSON document with `--json`, then the line on its calls (on
 * standard error with `--json`). A read that left runs for the next report prints what it read instead.
 *
 * @category programs
 */
export const relevance = Effect.fn("Relevance.relevance")(function* (
  options: RelevanceOptions
): Effect.fn.Return<void, RepoError, CiGitHub | CensusCache | CensusPullsGitHub | RelevanceTimes | Repo> {
  const github = yield* CiGitHub
  const pullsGitHub = yield* CensusPullsGitHub
  const timesService = yield* RelevanceTimes
  const now = yield* DateTime.now
  const until = O.getOrElse(options.until, () => now)
  const since = O.getOrElse(options.since, () => DateTime.subtract(until, { days: 7 }))
  if (DateTime.isGreaterThan(since, until)) {
    return yield* RepoError.make({
      path: "ci relevance",
      message: `--since (${DateTime.formatIso(since)}) is after --until (${DateTime.formatIso(until)})`
    })
  }
  const repository = yield* O.match(options.repo, { onNone: () => github.repository, onSome: Effect.succeed })
  const span = CensusSpan.make({ since, until })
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
    allocated: allocatedFor({ pull, packages: facts.packages, taskReads: facts.taskReads, table: partitions })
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
  const report = relevanceReportOf({
    span,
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
    yield* Console.log(A.join(relevanceLines(report), "\n"))
  }
  yield* say(summary)
})
