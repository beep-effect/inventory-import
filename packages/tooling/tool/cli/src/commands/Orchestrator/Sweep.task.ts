/**
 * `orchestrator sweep`: read every open pull request, the runs on each head, their review threads, `main`'s last push
 * and night runs and the role's record, once each, and sort the pull requests by the sweep's rules.
 *
 * **Details**
 *
 * Must not break: the calls are bounded, since the account's quota is shared. One list of the open pull requests, one
 * GraphQL query of their threads, one list of runs per head, `main`'s two runs as the merge gate reads them, and the
 * jobs of at most `SWEEP_JOB_READS` red runs, read only while `main`'s push run is red. A record that cannot be read is
 * said in the report, never a failure of the sweep; a GitHub read that fails fails it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Result from "effect/Result"
import * as Tuple from "effect/Tuple"

import type { RepoError } from "../../Cli.errors.ts"
import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { RoleStore } from "./RoleStore.service.ts"
import { SWEEP_JOB_READS, jobReadsOf, mainRedJobs, sweepOf } from "./Sweep.rules.ts"
import type { OrchestratorSweep } from "./Sweep.schema.ts"
import { SweepHead } from "./Sweep.schema.ts"
import { SweepGitHub } from "./SweepGitHub.service.ts"

/**
 * `orchestrator sweep`: every open pull request as green, red introduced, red inherited, cancelled and superseded,
 * conflicting, waiting on threads or still running, with its owner; the register's units past their lease; the open
 * pull requests per goal; and `main`'s last push and night runs.
 *
 * @category programs
 */
export const orchestratorSweep = Effect.fn("Orchestrator.sweep")(function* (): Effect.fn.Return<
  OrchestratorSweep,
  RepoError,
  SweepGitHub | MergeGitHub | RoleStore
> {
  const github = yield* SweepGitHub
  const merge = yield* MergeGitHub
  const store = yield* RoleStore
  const at = yield* DateTime.now
  const pulls = yield* github.openPulls
  const threads = yield* github.pullThreads
  const heads = yield* Effect.forEach(
    pulls,
    (pull) => github.headRuns(pull.head.sha).pipe(Effect.map((runs) => SweepHead.make({ pull, runs }))),
    { concurrency: 1 }
  )
  const mainPush = yield* merge.mainRun
  const night = yield* merge.nightRun
  const wanted = jobReadsOf({ heads, mainRed: mainRedJobs(mainPush) })
  const read = A.take(wanted, SWEEP_JOB_READS)
  const jobs = yield* Effect.forEach(
    read,
    (runId) => github.runJobs(runId).pipe(Effect.map((found) => Tuple.make(runId, found))),
    { concurrency: 1 }
  )
  const tip = yield* Effect.result(store.read)
  const record = tip.pipe(
    Result.map((done) => done.record),
    Result.mapError((failed) => failed.said)
  )
  return sweepOf({
    at,
    heads,
    threads,
    jobs: HashMap.fromIterable(jobs),
    mainPush,
    night,
    record,
    unreadRuns: A.length(wanted) - A.length(read)
  })
})
