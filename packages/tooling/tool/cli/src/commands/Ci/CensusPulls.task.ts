/**
 * `ci census-pulls`'s program: reads the completed runs of `ci.yml` made in a window and the jobs of every one of them
 * through `ci census`'s guarded read (its quota check, its cache and its `--budget`), reads the pull requests updated
 * since the window began through GraphQL, and prints the census (`CensusPulls.rules.ts`) as tables or as JSON, with
 * the line on the calls it made.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { RepoError } from "../../Cli.errors.ts"
import type { WorkflowRun } from "./Census.schema.ts"
import { CensusSpan } from "./Census.schema.ts"
import { runsWithJobs } from "./Census.task.ts"
import type { CensusCache } from "./CensusCache.service.ts"
import { pullsCensusLines, pullsCensusOf } from "./CensusPulls.rules.ts"
import { PullsCensus, PullsQuery } from "./CensusPulls.schema.ts"
import { CensusPullsGitHub } from "./CensusPulls.service.ts"
import { partialText, summaryLine } from "./CensusQuota.rules.ts"
import type { RunsWithJobs } from "./CensusQuota.schema.ts"
import { CiGitHub, RunsQuery } from "./CiGitHub.service.ts"

/** What `ci census-pulls` is given on its command line. */
interface CensusPullsOptions {
  readonly since: O.Option<DateTime.Utc>
  readonly until: O.Option<DateTime.Utc>
  readonly repo: O.Option<string>
  readonly budget: O.Option<number>
  readonly json: boolean
}

/** Every listed run, each once: this census reads the jobs of all of them, whatever their event or attempt. */
const everyRunOnce = (listed: ReadonlyArray<WorkflowRun>): ReadonlyArray<WorkflowRun> =>
  A.dedupeWith(listed, (one, other) => one.id === other.id)

/**
 * The census of a window's cost for each merged pull request: its runs listed and the jobs of every run read, guarded
 * by GitHub's quota, and the pull requests updated since the window began. No census, and no read of the pull
 * requests, while the read left runs for the next one.
 *
 * @category programs
 */
export const pullsCensusIn = Effect.fn("CensusPulls.pullsCensusIn")(function* (input: {
  readonly query: RunsQuery
  readonly budget: O.Option<number>
}): Effect.fn.Return<
  { readonly census: O.Option<PullsCensus>; readonly read: RunsWithJobs },
  RepoError,
  CiGitHub | CensusCache | CensusPullsGitHub
> {
  const pullsGitHub = yield* CensusPullsGitHub
  const read = yield* runsWithJobs({ query: input.query, choose: everyRunOnce, budget: input.budget })
  if (read.plan.left > 0) return { census: O.none<PullsCensus>(), read }
  const pulls = yield* pullsGitHub.pullRequestsSince(
    PullsQuery.make({ repository: input.query.repository, since: input.query.span.since })
  )
  return {
    census: O.some(pullsCensusOf({ span: input.query.span, listed: read.listed, reads: read.reads, pulls })),
    read
  }
})

/**
 * `ci census-pulls`: the window from the options (the last seven days by default), the repository from `--repo` or the
 * checkout, and the census printed as tables, or as one JSON document with `--json`, then the line on its calls (on
 * standard error with `--json`). A read that left runs for the next census prints what it read instead of the census.
 *
 * @category programs
 */
export const censusPulls = Effect.fn("CensusPulls.censusPulls")(function* (
  options: CensusPullsOptions
): Effect.fn.Return<void, RepoError, CiGitHub | CensusCache | CensusPullsGitHub> {
  const github = yield* CiGitHub
  const now = yield* DateTime.now
  const until = O.getOrElse(options.until, () => now)
  const since = O.getOrElse(options.since, () => DateTime.subtract(until, { days: 7 }))
  if (DateTime.isGreaterThan(since, until)) {
    return yield* RepoError.make({
      path: "ci census-pulls",
      message: `--since (${DateTime.formatIso(since)}) is after --until (${DateTime.formatIso(until)})`
    })
  }
  const repository = yield* O.match(options.repo, { onNone: () => github.repository, onSome: Effect.succeed })
  const take = yield* pullsCensusIn({
    query: RunsQuery.make({ repository, span: CensusSpan.make({ since, until }) }),
    budget: options.budget
  })
  const summary = summaryLine({ made: take.read.made, fromCache: take.read.fromCache, quota: take.read.quota })
  const say = options.json ? Console.error : Console.log
  if (O.isNone(take.census)) {
    yield* say(partialText(take.read.plan))
    yield* say(summary)
    return
  }
  if (options.json) {
    const text = yield* S.encodeEffect(S.fromJsonString(PullsCensus))(take.census.value).pipe(
      Effect.mapError((cause) => RepoError.make({ path: "ci census-pulls", message: cause.message }))
    )
    yield* Console.log(text)
  } else {
    yield* Console.log(A.join(pullsCensusLines(take.census.value), "\n"))
  }
  yield* say(summary)
})
