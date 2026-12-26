/**
 * `orchestrator sweep`: read every open pull request, the runs on each head, their review threads, `main`'s last push
 * and night runs and the role's record, once each, and sort the pull requests by the sweep's rules.
 *
 * **Details**
 *
 * Must not break: the calls are bounded, since the account's quota is shared. One list of the open pull requests, one
 * GraphQL query of their threads, one list of runs per head, `main`'s two runs as the merge gate reads them, and the
 * jobs of at most `SWEEP_JOB_READS` red runs, read only while `main`'s push run is red. A record that cannot be read is
 * said in the report, never a failure of the sweep; unavailable GitHub reads are named without discarding other results.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Tuple from "effect/Tuple"

import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { MainRun } from "../Pr/PrMerge.schema.ts"
import type { RoleRecord } from "./Role.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"
import { SWEEP_JOB_READS, jobReadsOf, mainRedJobs, sweepOf } from "./Sweep.rules.ts"
import type { OrchestratorSweep } from "./Sweep.schema.ts"
import { SweepHead } from "./Sweep.schema.ts"
import { SweepGitHub } from "./SweepGitHub.service.ts"

/**
 * The role's record as a report weighs it: what the store holds, or why it could not be read, which never fails the
 * report.
 *
 * @category programs
 */
export const recordRead: Effect.Effect<Result.Result<O.Option<RoleRecord>, string>, never, RoleStore> = RoleStore.pipe(
  Effect.flatMap((store) => store.read),
  Effect.mapBoth({ onSuccess: (tip) => tip.record, onFailure: (failed) => failed.said }),
  Effect.result
)

/**
 * `orchestrator sweep`: every open pull request as green, red introduced, red inherited, cancelled and superseded,
 * conflicting, waiting on threads or still running, with its owner; the register's units past their lease; the open
 * pull requests per goal; and `main`'s last push and night runs.
 *
 * @category programs
 */
export const orchestratorSweep = Effect.fn("Orchestrator.sweep")(function* (): Effect.fn.Return<
  OrchestratorSweep,
  never,
  SweepGitHub | MergeGitHub | RoleStore
> {
  const github = yield* SweepGitHub
  const merge = yield* MergeGitHub
  const at = yield* DateTime.now
  const pulls = yield* Effect.result(github.openPulls)
  const threads = yield* Effect.result(github.pullThreads)
  const open = Result.getOrElse(pulls, () => A.empty())
  const results = yield* Effect.forEach(
    open,
    (pull) =>
      github.headRuns(pull.head.sha).pipe(
        Effect.mapBoth({
          onSuccess: (runs) => SweepHead.make({ pull, runs }),
          onFailure: () => SweepHead.make({ pull, runs: [] })
        }),
        Effect.result
      ),
    { concurrency: 1 }
  )
  const heads = A.map(results, Result.merge)
  const push = yield* Effect.result(merge.mainRun)
  const night = yield* Effect.result(merge.nightRun)
  const mainPush = Result.getOrElse(push, () => MainRun.cases.None.make({}))
  const wanted = jobReadsOf({ heads, mainRed: mainRedJobs(mainPush) })
  const read = A.take(wanted, SWEEP_JOB_READS)
  const jobs = yield* Effect.forEach(
    read,
    (runId) =>
      github
        .runJobs(runId)
        .pipe(
          Effect.mapBoth({ onSuccess: (found) => Tuple.make(runId, found), onFailure: () => runId }),
          Effect.result
        ),
    { concurrency: 1 }
  )
  const foundJobs = A.getSuccesses(jobs)
  const record = yield* recordRead
  return sweepOf({
    at,
    heads,
    threads: Result.getOrElse(threads, () => A.empty()),
    failedHeads: A.map(A.getFailures(results), (head) => head.pull.number),
    unavailable: [
      ...(Result.isFailure(pulls) ? ["Pulls" as const] : []),
      ...(Result.isFailure(threads) ? ["Threads" as const] : []),
      ...(Result.isFailure(push) ? ["Push" as const] : []),
      ...(Result.isFailure(night) ? ["Night" as const] : [])
    ],
    jobs: HashMap.fromIterable(foundJobs),
    failedJobs: A.getFailures(jobs),
    mainPush,
    night: Result.getOrElse(night, () => MainRun.cases.None.make({})),
    record,
    unreadRuns: A.length(wanted) - A.length(foundJobs)
  })
})
