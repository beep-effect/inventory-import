/**
 * `orchestrator tell`: one pass that finds the jobs ended red on every open pull request's head, cuts the lines that
 * refused from each new one's log, and sends them to the T3 threads `orchestrator route` finds for its pull request,
 * so the session that owns it reads the refusal without asking GitHub.
 *
 * **Details**
 *
 * Must not break: only the holder's machine tells, however many machines run the timer. The same `routeOf` rule
 * finds owners for this pass, `orchestrator route` and the sweep, and `settledRoute` puts a pull request's root thread
 * in the place of a helper's that is gone, and leaves out any other thread that is gone, as it does for
 * `orchestrator route`. A pull request with nobody left is said, and not recorded. Before spending a log read, check
 * each distinct owner once per pass through `ThreadSend`. If any owner is waiting or cannot be checked, defer the whole
 * pull request. Its jobs can age out untold. Each send rechecks both the pull request and the receiving thread. Each
 * lookup and each read of a log has its own deadline; the send has none, since a message may have arrived when it is
 * cut off. The record is written after each pull request's messages, so a pass that is stopped forgets none it sent.
 * To find jobs a pass makes one paged GraphQL query, reads the quota (no call) and at most `TELL_LOG_READS` logs, and
 * for each log whose refusal names no file, that job's annotations: one more call.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { findFooter } from "../Pr/Provenance.rules.ts"
import type { SessionKey } from "../Pr/Provenance.schema.ts"
import type { RoleRecord } from "./Role.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"
import { routeOf, threadLostWords } from "./Route.rules.ts"
import { RouteFinding } from "./Route.schema.ts"
import { settledRoute } from "./Route.task.ts"
import { ownerWords } from "./Sweep.rules.ts"
import type { OwedThread } from "./Tell.rules.ts"
import {
  namesNoPlace,
  newJobs,
  owedThreads,
  reachedThreads,
  readsAllowed,
  recordAfter,
  refusalLines,
  tellMessage,
  toldJobOf
} from "./Tell.rules.ts"
import type { FailedJob, JobAnnotation, TellPull, ToldEntry, ToldJob } from "./Tell.schema.ts"
import { OrchestratorTell, TellDelivery } from "./Tell.schema.ts"
import { TellGitHub } from "./TellGitHub.service.ts"
import { tellLookup } from "./TellLookup.task.ts"
import { ThreadSend } from "./ThreadSend.service.ts"
import { ThreadStart } from "./ThreadStart.service.ts"
import { ToldRecord } from "./ToldRecord.service.ts"
import { ThreadPost } from "./Wake.schema.ts"

/** The failure of a read of GitHub that took too long, naming what was read. */
const slowRead =
  (what: string) =>
  (seconds: number): RepoError =>
    RepoError.make({ path: "gh", message: `${what} lookup timed out after ${seconds} seconds` })

/**
 * One job's log read and cut; a log that cannot be read is none, never a failure of the pass: the job is neither told
 * nor recorded, so a later pass within the window reads it again. When the cut names no file, the job's annotations
 * are read for the files; annotations that cannot be read add nothing.
 */
const toldJob = Effect.fn("Orchestrator.toldJob")(function* (
  job: FailedJob
): Effect.fn.Return<O.Option<ToldJob>, never, TellGitHub> {
  const github = yield* TellGitHub
  const log = yield* Effect.option(tellLookup({ read: github.jobLog(job.jobId), timedOut: slowRead("job log") }))
  if (O.isNone(log)) return O.none()
  const annotations = namesNoPlace(refusalLines(log.value))
    ? yield* tellLookup({ read: github.jobAnnotations(job.jobId), timedOut: slowRead("job annotations") }).pipe(
        Effect.orElseSucceed(() => A.empty<JobAnnotation>())
      )
    : A.empty<JobAnnotation>()
  return O.some(toldJobOf({ job, log: log.value, annotations }))
})

/** A pull request with new red jobs, what its route found, the jobs still to tell and the threads each is owed to. */
interface TellRoute {
  readonly pull: TellPull
  readonly findings: ReadonlyArray<RouteFinding>
  readonly jobs: ReadonlyArray<FailedJob>
  readonly owed: ReadonlyArray<OwedThread>
}

/** One pull request's route and what is owed: every job where no thread is reached, since no thread read any. */
const tellRoute = Effect.fn("Orchestrator.tellRoute")(function* (ask: {
  readonly pull: TellPull
  readonly current: O.Option<RoleRecord>
  readonly fresh: ReadonlyArray<FailedJob>
  readonly told: ReadonlyArray<ToldEntry>
}): Effect.fn.Return<TellRoute, never, ThreadSend> {
  const { pull } = ask
  const findings = yield* settledRoute(
    routeOf({ number: pull.number, place: findFooter(pull.body), record: Result.succeed(ask.current) })
  )
  const jobs = A.filter(ask.fresh, (job) => job.pull === pull.number)
  const owed = owedThreads({ findings, jobs, told: ask.told })
  return {
    pull,
    findings,
    owed,
    jobs: A.isReadonlyArrayEmpty(reachedThreads(findings))
      ? jobs
      : A.filter(jobs, (job) => A.some(owed, (thread) => A.some(thread.jobs, (one) => one.jobId === job.jobId)))
  }
})

/** The ids of some jobs. */
const idsOf = (jobs: ReadonlyArray<FailedJob>): ReadonlyArray<number> => A.map(jobs, (job) => job.jobId)

/** That a route's every thread is gone, when it named some and none is left to reach. */
const nobodyLeft = (route: TellRoute): O.Option<TellDelivery> => {
  const gone = A.filter(route.findings, RouteFinding.guards.ThreadLost)
  return A.isReadonlyArrayNonEmpty(gone) && A.isReadonlyArrayEmpty(reachedThreads(route.findings))
    ? O.some(
        TellDelivery.cases.Lost.make({
          pull: route.pull.number,
          jobs: idsOf(route.jobs),
          owner: ownerWords(route.findings),
          said: A.join(A.map(gone, threadLostWords), " ")
        })
      )
    : O.none()
}

/** One thread's message: the jobs read for it, and what a dry run or a send says of it. */
interface ThreadTell {
  readonly threadId: SessionKey
  readonly jobs: ReadonlyArray<ToldJob>
  readonly message: string
}

/** What each owing thread is told of the jobs whose logs were read; a thread that owes none of them gets nothing. */
const threadTells = (ask: TellRoute & { readonly told: ReadonlyArray<ToldJob> }): ReadonlyArray<ThreadTell> =>
  A.filter(
    A.map(ask.owed, (thread) => {
      const jobs = A.filter(ask.told, (told) => A.contains(idsOf(thread.jobs), told.job.jobId))
      const left = A.length(thread.jobs) - A.length(jobs)
      return {
        threadId: thread.threadId,
        jobs,
        message: tellMessage({ pull: ask.pull, findings: ask.findings, jobs, left })
      }
    }),
    (tell) => A.isReadonlyArrayNonEmpty(tell.jobs)
  )

/** The messages about one pull request's new red jobs: one to each thread it owes them to, or that it names none. */
const deliver = Effect.fn("Orchestrator.deliverTell")(function* (
  ask: TellRoute & { readonly told: ReadonlyArray<ToldJob>; readonly dryRun: boolean }
): Effect.fn.Return<ReadonlyArray<TellDelivery>, never, ThreadSend | MergeGitHub> {
  const threads = yield* ThreadSend
  if (A.isReadonlyArrayEmpty(ask.owed)) {
    return A.of(
      TellDelivery.cases.Unreachable.make({
        pull: ask.pull.number,
        jobs: A.map(ask.told, (told) => told.job.jobId),
        owner: ownerWords(ask.findings)
      })
    )
  }
  const tells = threadTells(ask)
  if (ask.dryRun) {
    return A.map(tells, ({ threadId, jobs, message }) =>
      TellDelivery.cases.Drafted.make({
        pull: ask.pull.number,
        threadId,
        jobs: A.map(jobs, (told) => told.job.jobId),
        message
      })
    )
  }
  const github = yield* MergeGitHub
  return yield* Effect.forEach(
    tells,
    Effect.fnUntraced(function* (tell: ThreadTell): Effect.fn.Return<TellDelivery, never, never> {
      const { threadId, message } = tell
      const fields = { pull: ask.pull.number, threadId, jobs: A.map(tell.jobs, (told) => told.job.jobId) }
      const target = yield* tellLookup({
        read: github.target(fields.pull),
        timedOut: slowRead("pull request")
      }).pipe(Effect.result)
      if (Result.isFailure(target)) {
        return TellDelivery.cases.SendFailed.make({ ...fields, said: target.failure.message })
      }
      if (!target.success.open) {
        return TellDelivery.cases.Skipped.make({ ...fields, said: "the pull request closed or merged" })
      }
      if (!A.every(tell.jobs, (job) => Str.Equivalence(job.job.head, target.success.head))) {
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
    (pull) => tellRoute({ pull, current, fresh, told: kept }),
    { concurrency: 4 }
  )
  const owing = A.flatMap(routes, (route) => route.jobs)
  const threads = yield* ThreadSend
  const checks = yield* Effect.forEach(
    A.dedupe(A.flatMap(routes, (route) => A.map(route.owed, (thread) => thread.threadId))),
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
  const waits = A.flatMap(routes, ({ pull, jobs, owed }) =>
    A.map(
      A.filter(blocked, (failure) => A.some(owed, (thread) => thread.threadId === failure.threadId)),
      ({ threadId, said }) =>
        TellDelivery.cases.SendFailed.make({
          pull: pull.number,
          threadId,
          jobs: idsOf(jobs),
          said: `Deferred the whole pull request because ${said}`
        })
    )
  )
  const deferred: ReadonlyArray<TellDelivery> = A.appendAll(waits, A.getSomes(A.map(routes, nobodyLeft)))
  const eligible = A.filter(
    fresh,
    (job) =>
      A.some(owing, (one) => one.pull === job.pull && one.jobId === job.jobId) &&
      !A.some(deferred, (failure) => failure.pull === job.pull)
  )
  const quota = yield* github.coreQuota
  const read = A.take(eligible, readsAllowed({ wanted: A.length(eligible), quota }))
  const entries = yield* Ref.make(kept)
  // One pull request at a time, its record written before the next one's logs are read: systemd stops a slow pass.
  const passed = yield* Effect.forEach(
    A.filter(routes, ({ pull }) => A.some(read, (job) => job.pull === pull.number)),
    Effect.fnUntraced(function* (
      route: TellRoute
    ): Effect.fn.Return<
      { readonly told: ReadonlyArray<ToldJob>; readonly deliveries: ReadonlyArray<TellDelivery> },
      RepoError,
      TellGitHub | ThreadSend | MergeGitHub
    > {
      const cut = yield* Effect.forEach(
        A.filter(read, (job) => job.pull === route.pull.number),
        toldJob,
        { concurrency: 1 }
      )
      const told = A.getSomes(cut)
      if (A.isReadonlyArrayEmpty(told)) return { told, deliveries: A.empty<TellDelivery>() }
      const deliveries = yield* deliver({ ...route, told, dryRun: ask.dryRun })
      if (!ask.dryRun) {
        const next = recordAfter({
          kept: yield* Ref.get(entries),
          jobs: A.map(told, (job) => job.job),
          deliveries,
          now: yield* DateTime.now
        })
        yield* record.write(next)
        yield* Ref.set(entries, next)
      }
      return { told, deliveries }
    }),
    { concurrency: 1 }
  )
  return OrchestratorTell.cases.Ran.make({
    at,
    deliveries: A.appendAll(
      deferred,
      A.flatMap(passed, (one) => one.deliveries)
    ),
    waiting: A.length(owing) - A.length(A.flatMap(passed, (one) => one.told))
  })
})
