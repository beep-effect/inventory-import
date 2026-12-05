/**
 * `ci census-pulls`'s program: lists the completed runs of `ci.yml` made in a window as `ci census` does, reads the
 * jobs of every run four at a time (each `gh` call tried again twice on a failure), reads the pull requests updated
 * since the window began through GraphQL, and prints the census (`CensusPulls.rules.ts`) as tables or as JSON.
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
import { CensusSpan, RunRead } from "./Census.schema.ts"
import { ghAgain, ghAtOnce, runsOf } from "./Census.task.ts"
import { pullsCensusLines, pullsCensusOf } from "./CensusPulls.rules.ts"
import { PullsCensus, PullsQuery } from "./CensusPulls.schema.ts"
import { CensusPullsGitHub } from "./CensusPulls.service.ts"
import { CiGitHub, RunRef, RunsQuery } from "./CiGitHub.service.ts"

/** What `ci census-pulls` is given on its command line. */
interface CensusPullsOptions {
  readonly since: O.Option<DateTime.Utc>
  readonly until: O.Option<DateTime.Utc>
  readonly repo: O.Option<string>
  readonly json: boolean
}

/**
 * The census of a window's cost for each merged pull request: its runs listed, the jobs of every run read, four `gh`
 * calls at a time, and the pull requests updated since the window began.
 *
 * @category programs
 */
export const pullsCensusIn = Effect.fn("CensusPulls.pullsCensusIn")(function* (
  query: RunsQuery
): Effect.fn.Return<PullsCensus, RepoError, CiGitHub | CensusPullsGitHub> {
  const github = yield* CiGitHub
  const pullsGitHub = yield* CensusPullsGitHub
  const listed = yield* runsOf(query)
  const reads = yield* Effect.forEach(
    A.dedupeWith(listed, (one, other) => one.id === other.id),
    (run) =>
      github.jobsOf(RunRef.make({ repository: query.repository, id: run.id })).pipe(
        ghAgain,
        Effect.map((jobs) => RunRead.make({ run, jobs }))
      ),
    { concurrency: ghAtOnce }
  )
  const pulls = yield* pullsGitHub.pullRequestsSince(
    PullsQuery.make({ repository: query.repository, since: query.span.since })
  )
  return pullsCensusOf({ span: query.span, listed, reads, pulls })
})

/**
 * `ci census-pulls`: the window from the options (the last seven days by default), the repository from `--repo` or the
 * checkout, and the census printed as tables, or as one JSON document with `--json`.
 *
 * @category programs
 */
export const censusPulls = Effect.fn("CensusPulls.censusPulls")(function* (
  options: CensusPullsOptions
): Effect.fn.Return<void, RepoError, CiGitHub | CensusPullsGitHub> {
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
  const found = yield* pullsCensusIn(RunsQuery.make({ repository, span: CensusSpan.make({ since, until }) }))
  if (options.json) {
    const text = yield* S.encodeEffect(S.fromJsonString(PullsCensus))(found).pipe(
      Effect.mapError((cause) => RepoError.make({ path: "ci census-pulls", message: cause.message }))
    )
    yield* Console.log(text)
    return
  }
  yield* Console.log(A.join(pullsCensusLines(found), "\n"))
})
