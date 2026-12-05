/**
 * `ci census`'s program: lists the completed runs of `ci.yml` made in a window through `gh`, halving a window whose
 * listing reached GitHub's cap until each half fits, reads the jobs of each first attempt four runs at a time (each
 * `gh` call tried again twice on a failure), and prints the census (`Census.rules.ts`) as tables or as JSON.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"

import { RepoError } from "../../Cli.errors.ts"
import { censusLines, censusOf, halves, spanFits, toMeasure } from "./Census.rules.ts"
import type { WorkflowRun } from "./Census.schema.ts"
import { Census, CensusSpan, RunRead } from "./Census.schema.ts"
import { CiGitHub, RunRef, RunsQuery } from "./CiGitHub.service.ts"

/**
 * How many `gh` calls the census makes at once.
 *
 * @category constants
 */
export const ghAtOnce = 4

/**
 * A `gh` call tried again twice, a second then two apart, since GitHub's API answers a long read with an
 * occasional 502. Its failure stays the call's own.
 *
 * @category combinators
 */
export const ghAgain = <A, R>(call: Effect.Effect<A, RepoError, R>): Effect.Effect<A, RepoError, R> =>
  Effect.retry(call, { times: 2, schedule: Schedule.exponential("1 second") })

/** What `ci census` is given on its command line. */
interface CensusOptions {
  readonly since: O.Option<DateTime.Utc>
  readonly until: O.Option<DateTime.Utc>
  readonly repo: O.Option<string>
  readonly json: boolean
}

/**
 * Every completed run of `ci.yml` made in a window: one listing when it fits, else each half listed the same way.
 *
 * @category programs
 */
export const runsOf = Effect.fn("Census.runsOf")(function* (
  query: RunsQuery
): Effect.fn.Return<ReadonlyArray<WorkflowRun>, RepoError, CiGitHub> {
  const github = yield* CiGitHub
  const listing = yield* github.runsIn(query).pipe(ghAgain)
  if (spanFits(listing)) return listing.runs
  const [early, late] = halves(query.span)
  const first = yield* runsOf(RunsQuery.make({ repository: query.repository, span: early }))
  const second = yield* runsOf(RunsQuery.make({ repository: query.repository, span: late }))
  return A.appendAll(first, second)
})

/**
 * The census of a window: its runs listed, the jobs of each run measured read, four `gh` calls at a time.
 *
 * @category programs
 */
export const censusIn = Effect.fn("Census.censusIn")(function* (
  query: RunsQuery
): Effect.fn.Return<Census, RepoError, CiGitHub> {
  const github = yield* CiGitHub
  const listed = yield* runsOf(query)
  const reads = yield* Effect.forEach(
    toMeasure(listed),
    (run) =>
      github.jobsOf(RunRef.make({ repository: query.repository, id: run.id })).pipe(
        ghAgain,
        Effect.map((jobs) => RunRead.make({ run, jobs }))
      ),
    { concurrency: ghAtOnce }
  )
  return censusOf({ span: query.span, listed, reads })
})

/**
 * `ci census`: the window from the options (the last seven days by default), the repository from `--repo` or the
 * checkout, and the census printed as tables, or as one JSON document with `--json`.
 *
 * @category programs
 */
export const census = Effect.fn("Census.census")(function* (
  options: CensusOptions
): Effect.fn.Return<void, RepoError, CiGitHub> {
  const github = yield* CiGitHub
  const now = yield* DateTime.now
  const until = O.getOrElse(options.until, () => now)
  const since = O.getOrElse(options.since, () => DateTime.subtract(until, { days: 7 }))
  if (DateTime.isGreaterThan(since, until)) {
    return yield* RepoError.make({
      path: "ci census",
      message: `--since (${DateTime.formatIso(since)}) is after --until (${DateTime.formatIso(until)})`
    })
  }
  const repository = yield* O.match(options.repo, { onNone: () => github.repository, onSome: Effect.succeed })
  const found = yield* censusIn(RunsQuery.make({ repository, span: CensusSpan.make({ since, until }) }))
  if (options.json) {
    const text = yield* S.encodeEffect(S.fromJsonString(Census))(found).pipe(
      Effect.mapError((cause) => RepoError.make({ path: "ci census", message: cause.message }))
    )
    yield* Console.log(text)
    return
  }
  yield* Console.log(A.join(censusLines(found), "\n"))
})
