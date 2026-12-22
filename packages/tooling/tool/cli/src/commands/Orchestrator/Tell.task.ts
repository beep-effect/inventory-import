/**
 * `orchestrator tell`: one pass that finds the jobs ended red on every open pull request's head, cuts the lines that
 * refused from each new one's log, and sends them to the T3 threads `orchestrator route` finds for its pull request,
 * so the session that owns it reads the refusal without asking GitHub.
 *
 * **Details**
 *
 * Must not break: only the machine the role's holder runs on tells, so one red job reaches its owner once however
 * many machines run the timer; this machine's name is the one `ThreadStart` starts threads on. The owner is found by `routeOf`, the rule `orchestrator route` and the sweep use, and
 * reached by `ThreadSend`, the send the sweep's delivery uses: there is one way to reach an owner. Each send rechecks the pull request. A pass makes one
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
import type { FailedJob, JobAnnotation, TellPull, ToldJob } from "./Tell.schema.ts"
import { OrchestratorTell, TellDelivery } from "./Tell.schema.ts"
import { TellGitHub } from "./TellGitHub.service.ts"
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

/** The messages about one pull request's new red jobs: one to each thread its route finds, or that none was found. */
const deliver = Effect.fn("Orchestrator.deliverTell")(function* (ask: {
  readonly pull: TellPull
  readonly jobs: ReadonlyArray<ToldJob>
  readonly record: Result.Result<O.Option<RoleRecord>, string>
  readonly dryRun: boolean
}): Effect.fn.Return<ReadonlyArray<TellDelivery>, never, ThreadSend | MergeGitHub> {
  const threads = yield* ThreadSend
  const ids = A.map(ask.jobs, (told) => told.job.jobId)
  const findings = routeOf({ number: ask.pull.number, place: findFooter(ask.pull.body), record: ask.record })
  const reached = reachedThreads(findings)
  if (A.isReadonlyArrayEmpty(reached)) {
    return A.of(TellDelivery.cases.Unreachable.make({ pull: ask.pull.number, jobs: ids, owner: ownerWords(findings) }))
  }
  const message = tellMessage({ pull: ask.pull.number, jobs: ask.jobs })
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
      const target = yield* Effect.result(github.target(fields.pull))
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
