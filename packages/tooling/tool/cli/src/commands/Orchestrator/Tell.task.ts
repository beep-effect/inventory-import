/**
 * `orchestrator tell`: one pass that finds the jobs ended red on every open pull request's head, cuts the lines that
 * refused from each new one's log, and sends them to the T3 threads `orchestrator route` finds for its pull request,
 * so the session that owns it reads the refusal without asking GitHub.
 *
 * **Details**
 *
 * Must not break: only the machine the role's holder runs on tells, so one red job reaches its owner once however
 * many machines run the timer; this machine's name is the one `ThreadStart` starts threads on. The owner is found by `routeOf`, the rule `orchestrator route` and the sweep use, and
 * reached through T3 MCP after a fresh read of the pull request for each owner. A pass makes one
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
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { findFooter } from "../Pr/Provenance.rules.ts"
import type { RoleRecord } from "./Role.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"
import { routeOf } from "./Route.rules.ts"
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
import type { FailedJob, JobAnnotation, TellPull, ToldEntry, ToldJob } from "./Tell.schema.ts"
import { OrchestratorTell, TellDelivery } from "./Tell.schema.ts"
import { TellGitHub } from "./TellGitHub.service.ts"
import { TellQueue } from "./TellQueue.service.ts"
import { ThreadStart } from "./ThreadStart.service.ts"
import { ToldRecord } from "./ToldRecord.service.ts"
import { ThreadSendFailed } from "./Wake.errors.ts"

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

/** T3 cannot recheck GitHub when it drains a queue. Keep blocked jobs in the tell record until a later pass. */
const postTell = Effect.fn("Orchestrator.postTell")(function* (ask: {
  readonly pull: number
  readonly jobs: ReadonlyArray<ToldJob>
  readonly threadId: string
  readonly message: string
}): Effect.fn.Return<O.Option<TellDelivery>, ThreadSendFailed, TellQueue | MergeGitHub | Scope.Scope> {
  const { pull, threadId } = ask
  const service = yield* TellQueue
  const queue = yield* service.connect
  const entries = yield* queue.list(threadId)
  const prefix = `Red on #${pull}, told by \`bun run beep orchestrator tell\``
  yield* Effect.forEach(
    A.filter(entries, (entry) => Str.startsWith(entry.text, prefix)),
    (entry) => queue.cancel({ threadId, queuedRunId: entry.queuedRunId }),
    { concurrency: 1, discard: true }
  )
  const waiting = yield* queue.waiting(threadId)
  const github = yield* MergeGitHub
  const target = yield* github
    .target(pull)
    .pipe(Effect.mapError((error) => ThreadSendFailed.make({ said: error.message })))
  if (!target.open || !A.every(ask.jobs, (job) => Str.Equivalence(job.job.head, target.head))) return O.none()
  const fields = { pull, threadId, jobs: A.map(ask.jobs, (job) => job.job.jobId) }
  if (waiting) return O.some(TellDelivery.cases.Queued.make(fields))
  const sent = yield* queue.send({ threadId, message: ask.message })
  return O.some(sent ? TellDelivery.cases.Sent.make(fields) : TellDelivery.cases.Queued.make(fields))
}, Effect.scoped)

/** The messages about one pull request's new red jobs: one to each thread its route finds, or that none was found. */
const deliver = Effect.fn("Orchestrator.deliverTell")(function* (ask: {
  readonly pull: TellPull
  readonly jobs: ReadonlyArray<ToldJob>
  readonly kept: ReadonlyArray<ToldEntry>
  readonly record: Result.Result<O.Option<RoleRecord>, string>
  readonly dryRun: boolean
}): Effect.fn.Return<ReadonlyArray<TellDelivery>, never, TellQueue | MergeGitHub> {
  const ids = A.map(ask.jobs, (told) => told.job.jobId)
  const findings = routeOf({ number: ask.pull.number, place: findFooter(ask.pull.body), record: ask.record })
  const reached = reachedThreads(findings)
  if (A.isReadonlyArrayEmpty(reached)) {
    return A.of(TellDelivery.cases.Unreachable.make({ pull: ask.pull.number, jobs: ids, owner: ownerWords(findings) }))
  }
  if (ask.dryRun) {
    const message = tellMessage({ pull: ask.pull.number, jobs: ask.jobs })
    return A.map(reached, (threadId) =>
      TellDelivery.cases.Drafted.make({ pull: ask.pull.number, threadId, jobs: ids, message })
    )
  }
  const attempts = yield* Effect.forEach(
    reached,
    (threadId) => {
      const sent = (job: ToldJob) =>
        A.some(
          ask.kept,
          (entry) =>
            entry.pull === ask.pull.number &&
            entry.jobId === job.job.jobId &&
            O.exists(entry.sentTo, (threads) => A.contains(threads, threadId))
        )
      const remaining = A.filter(ask.jobs, (job) => !sent(job))
      if (A.isReadonlyArrayEmpty(remaining)) return Effect.succeedNone
      return postTell({
        pull: ask.pull.number,
        threadId,
        jobs: remaining,
        message: tellMessage({ pull: ask.pull.number, jobs: remaining })
      }).pipe(
        Effect.catch((failed) =>
          Effect.succeedSome(
            TellDelivery.cases.SendFailed.make({
              pull: ask.pull.number,
              threadId,
              jobs: A.map(remaining, (job) => job.job.jobId),
              said: failed.said
            })
          )
        )
      )
    },
    { concurrency: 1 }
  )
  return A.getSomes(attempts)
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
  TellGitHub | RoleStore | TellQueue | MergeGitHub | ThreadStart | ToldRecord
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
  const quota = yield* github.coreQuota
  const read = A.take(fresh, readsAllowed({ wanted: A.length(fresh), quota }))
  const cut = yield* Effect.forEach(read, toldJob, { concurrency: 1 })
  const told = A.getSomes(cut)
  const deliveries = yield* Effect.forEach(
    A.filter(pulls, (pull) => A.some(told, (job) => job.job.pull === pull.number)),
    (pull) =>
      deliver({
        pull,
        jobs: A.filter(told, (job) => job.job.pull === pull.number),
        kept,
        record: Result.succeed(current),
        dryRun: ask.dryRun
      }),
    { concurrency: 1 }
  )
  const all = A.flatten(deliveries)
  const toldAt = yield* DateTime.now
  if (!ask.dryRun) {
    yield* record.write(recordAfter({ kept, jobs: A.map(told, (job) => job.job), deliveries: all, now: toldAt }))
  }
  return OrchestratorTell.cases.Ran.make({ at, deliveries: all, waiting: A.length(fresh) - A.length(told) })
})
