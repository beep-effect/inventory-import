/**
 * `orchestrator tell`: one pass that finds the jobs ended red on every open pull request's head, cuts the lines that
 * refused from each new one's log, and sends them to the T3 threads `orchestrator route` finds for its pull request,
 * so the session that owns it reads the refusal without asking GitHub.
 *
 * **Details**
 *
 * Must not break: only the holder's machine tells, however many machines run the timer. The same `routeOf` rule
 * finds owners for this pass, `orchestrator route` and the sweep, and `settledRoute` puts a pull request's root thread
 * in the place of a helper's that is gone, as it does for `orchestrator route`. Before spending a log read, check each
 * distinct owner once per pass through `ThreadSend`. If any owner is waiting or cannot be checked, defer the whole pull request. Its jobs can age out untold. Each send rechecks both the pull
 * request and the receiving thread. Each lookup has its own deadline. To find jobs a pass makes one paged
 * GraphQL query, reads the quota (no call) and at most `TELL_LOG_READS` logs, and for each log whose refusal names no
 * file, that job's annotations: one more call.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { findFooter } from "../Pr/Provenance.rules.ts"
import type { RoleRecord } from "./Role.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"
import { routeOf } from "./Route.rules.ts"
import type { RouteFinding } from "./Route.schema.ts"
import { settledRoute } from "./Route.task.ts"
import { ownerWords } from "./Sweep.rules.ts"
import {
  namesNoPlace,
  newJobs,
  reachedThreads,
  readsAllowed,
  recordAfter,
  refusalLines,
  tellMessage,
  toldJobOf
} from "./Tell.rules.ts"
import type { FailedJob, JobAnnotation, TellPull, ToldJob } from "./Tell.schema.ts"
import { OrchestratorTell, TellDelivery } from "./Tell.schema.ts"
import { TellGitHub } from "./TellGitHub.service.ts"
import { tellLookup } from "./TellLookup.task.ts"
import { ThreadSend } from "./ThreadSend.service.ts"
import { ThreadStart } from "./ThreadStart.service.ts"
import { ToldRecord } from "./ToldRecord.service.ts"
import { ThreadPost } from "./Wake.schema.ts"

/**
 * One job's log read and cut; a log that cannot be read is none, never a failure of the pass: the job is neither told
 * nor recorded, so a later pass within the window reads it again. When the cut names no file, the job's annotations
 * are read for the files; annotations that cannot be read add nothing.
 */
const toldJob = Effect.fn("Orchestrator.toldJob")(function* (
  job: FailedJob
): Effect.fn.Return<O.Option<ToldJob>, never, TellGitHub> {
  const github = yield* TellGitHub
  const log = yield* Effect.option(github.jobLog(job.jobId))
  if (O.isNone(log)) return O.none()
  const annotations = namesNoPlace(refusalLines(log.value))
    ? yield* github.jobAnnotations(job.jobId).pipe(Effect.orElseSucceed(() => A.empty<JobAnnotation>()))
    : A.empty<JobAnnotation>()
  return O.some(toldJobOf({ job, log: log.value, annotations }))
})

/** A pull request with new red jobs, what its route found and the threads its message goes to. */
interface TellRoute {
  readonly pull: TellPull
  readonly findings: ReadonlyArray<RouteFinding>
  readonly reached: ReadonlyArray<string>
}

/** The threads one pull request's message goes to: its helper's, or its root's when the helper's is gone. */
const tellRoute = Effect.fn("Orchestrator.tellRoute")(function* (ask: {
  readonly pull: TellPull
  readonly current: O.Option<RoleRecord>
}): Effect.fn.Return<TellRoute, never, ThreadSend> {
  const { pull } = ask
  const findings = yield* settledRoute(
    routeOf({ number: pull.number, place: findFooter(pull.body), record: Result.succeed(ask.current) })
  )
  return { pull, findings, reached: reachedThreads(findings) }
})

/** The messages about one pull request's new red jobs: one to each thread its route finds, or that none was found. */
const deliver = Effect.fn("Orchestrator.deliverTell")(function* (
  ask: TellRoute & { readonly jobs: ReadonlyArray<ToldJob>; readonly dryRun: boolean }
): Effect.fn.Return<ReadonlyArray<TellDelivery>, never, ThreadSend | MergeGitHub> {
  const threads = yield* ThreadSend
  const ids = A.map(ask.jobs, (told) => told.job.jobId)
  const { findings, reached } = ask
  if (A.isReadonlyArrayEmpty(reached)) {
    return A.of(TellDelivery.cases.Unreachable.make({ pull: ask.pull.number, jobs: ids, owner: ownerWords(findings) }))
  }
  const message = tellMessage(ask)
  if (ask.dryRun) {
    return A.map(reached, (threadId) =>
      TellDelivery.cases.Drafted.make({ pull: ask.pull.number, threadId, jobs: ids, message })
    )
  }
  const github = yield* MergeGitHub
  return yield* Effect.forEach(
    reached,
    Effect.fnUntraced(function* (threadId: string): Effect.fn.Return<TellDelivery, never, never> {
      const fields = { pull: ask.pull.number, threadId, jobs: ids }
      const target = yield* tellLookup({
        read: github.target(fields.pull),
        timedOut: (seconds) =>
          RepoError.make({
            path: "gh",
            message: `pull request lookup timed out after ${seconds} seconds`
          })
      }).pipe(Effect.result)
      if (Result.isFailure(target)) {
        return TellDelivery.cases.SendFailed.make({ ...fields, said: target.failure.message })
      }
      if (!target.success.open) {
        return TellDelivery.cases.Skipped.make({ ...fields, said: "the pull request closed or merged" })
      }
      if (!A.every(ask.jobs, (job) => Str.Equivalence(job.job.head, target.success.head))) {
        return TellDelivery.cases.Skipped.make({ ...fields, said: "the pull request head changed" })
      }
      return yield* threads.steer(ThreadPost.make({ threadId, message })).pipe(
        Effect.match({
          onFailure: (failed) => TellDelivery.cases.SendFailed.make({ ...fields, said: failed.said }),
          onSuccess: () => TellDelivery.cases.Sent.make(fields)
        })
      )
    }),
    { concurrency: 1 }
  )
})

/**
 * `orchestrator tell`: on the holder's machine, the new red jobs of open pull requests, as many as the core quota allows, each told to its owner with the
 * lines that refused; elsewhere, or with no holder, nothing read. A dry run writes each message out instead, and
 * sends and records nothing.
 *
 * @category programs
 */
export const orchestratorTell = Effect.fn("Orchestrator.tell")(function* (ask: {
  readonly dryRun: boolean
}): Effect.fn.Return<
  OrchestratorTell,
  RepoError,
  TellGitHub | RoleStore | ThreadSend | MergeGitHub | ThreadStart | ToldRecord
> {
  const store = yield* RoleStore
  const tip = yield* Effect.result(store.read)
  if (Result.isFailure(tip)) return OrchestratorTell.cases.RecordUnread.make({ said: tip.failure.said })
  const current = tip.success.record
  if (O.isNone(current)) return OrchestratorTell.cases.NoHolder.make({})
  const starter = yield* ThreadStart
  const machine = yield* starter.machine
  const holder = current.value.holder.machine
  if (!Str.Equivalence(machine, holder)) return OrchestratorTell.cases.Elsewhere.make({ machine, holder })

  const github = yield* TellGitHub
  const record = yield* ToldRecord
  const at = yield* DateTime.now
  const kept = yield* record.read
  const pulls = yield* github.failedJobs
  const fresh = newJobs({ pulls, told: kept, now: at })
  const routes = yield* Effect.forEach(
    A.filter(pulls, (pull) => A.some(fresh, (job) => job.pull === pull.number)),
    (pull) => tellRoute({ pull, current }),
    { concurrency: 4 }
  )
  const threads = yield* ThreadSend
  const checks = yield* Effect.forEach(
    A.dedupe(A.flatMap(routes, (route) => route.reached)),
    (threadId) =>
      threads.checkReady(threadId).pipe(
        Effect.match({
          onFailure: (failed) => O.some({ threadId, said: failed.said }),
          onSuccess: () => O.none()
        })
      ),
    { concurrency: 4 }
  )
  const blocked = A.getSomes(checks)
  const deferred = A.flatMap(routes, ({ pull, reached }) =>
    A.map(
      A.filter(blocked, (failure) => A.contains(reached, failure.threadId)),
      ({ threadId, said }) =>
        TellDelivery.cases.SendFailed.make({
          pull: pull.number,
          threadId,
          jobs: A.map(
            A.filter(fresh, (job) => job.pull === pull.number),
            (job) => job.jobId
          ),
          said: `Deferred the whole pull request because ${said}`
        })
    )
  )
  const eligible = A.filter(fresh, (job) => !A.some(deferred, (failure) => failure.pull === job.pull))
  const quota = yield* github.coreQuota
  const read = A.take(eligible, readsAllowed({ wanted: A.length(eligible), quota }))
  const cut = yield* Effect.forEach(read, toldJob, { concurrency: 1 })
  const told = A.getSomes(cut)
  const deliveries = yield* Effect.forEach(
    A.filter(routes, ({ pull }) => A.some(told, (job) => job.job.pull === pull.number)),
    (route) =>
      deliver({
        ...route,
        jobs: A.filter(told, (job) => job.job.pull === route.pull.number),
        dryRun: ask.dryRun
      }),
    { concurrency: 1 }
  )
  const all = A.appendAll(deferred, A.flatten(deliveries))
  const toldAt = yield* DateTime.now
  if (!ask.dryRun) {
    yield* record.write(recordAfter({ kept, jobs: A.map(told, (job) => job.job), deliveries: all, now: toldAt }))
  }
  return OrchestratorTell.cases.Ran.make({ at, deliveries: all, waiting: A.length(fresh) - A.length(told) })
})
