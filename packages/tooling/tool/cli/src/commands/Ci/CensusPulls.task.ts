/**
 * `ci census-pulls`'s program: reads the completed runs of `ci.yml` made in a window and the jobs of every one of them
 * through `ci census`'s guarded read (its quota check, its cache and its `--budget`), reads the pull requests updated
 * since the window began through GraphQL, and prints the census (`CensusPulls.rules.ts`) as tables or as JSON, with
 * the line on the calls it made.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { RepoError } from "../../Cli.errors.ts"
import type { WorkflowRun } from "./Census.schema.ts"
import type { CensusOptions } from "./Census.task.ts"
import { censusRun, runsWithJobs } from "./Census.task.ts"
import type { CensusCache } from "./CensusCache.service.ts"
import { pullsCensusLines, pullsCensusOf } from "./CensusPulls.rules.ts"
import { PullsCensus, PullsCensusTake, PullsQuery } from "./CensusPulls.schema.ts"
import { CensusPullsGitHub } from "./CensusPulls.service.ts"
import type { CiGitHub, RunsQuery } from "./CiGitHub.service.ts"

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
}): Effect.fn.Return<PullsCensusTake, RepoError, CiGitHub | CensusCache | CensusPullsGitHub> {
  const pullsGitHub = yield* CensusPullsGitHub
  const read = yield* runsWithJobs({ query: input.query, choose: everyRunOnce, budget: input.budget })
  if (read.plan.left > 0) return PullsCensusTake.make({ census: O.none<PullsCensus>(), read })
  const pulls = yield* pullsGitHub.pullRequestsSince(
    PullsQuery.make({ repository: input.query.repository, since: input.query.span.since, files: "UntilCode" })
  )
  return PullsCensusTake.make({
    census: O.some(pullsCensusOf({ span: input.query.span, listed: read.listed, reads: read.reads, pulls })),
    read
  })
})

/**
 * `ci census-pulls`: the cost of each merged pull request in a window, printed as tables, or as one JSON document with
 * `--json` (`censusRun`).
 *
 * @category programs
 */
export const censusPulls = (
  options: CensusOptions
): Effect.Effect<void, RepoError, CiGitHub | CensusCache | CensusPullsGitHub> =>
  censusRun({
    command: "ci census-pulls",
    options,
    take: (query) => pullsCensusIn({ query, budget: options.budget }),
    json: S.encodeEffect(S.fromJsonString(PullsCensus)),
    lines: pullsCensusLines
  }).pipe(Effect.asVoid)
