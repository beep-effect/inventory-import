/**
 * Reads why the failed jobs of a window failed, one GitHub call for each job, inside the calls the census has left.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"

import type { RepoError } from "../../Cli.errors.ts"
import type { RunRead } from "../Ci/Census.schema.ts"
import { WorkflowJob } from "../Ci/Census.schema.ts"
import { ghAgain, ghAtOnce } from "../Ci/Census.task.ts"
import { CiGitHub, RunRef } from "../Ci/CiGitHub.service.ts"
import { jobReasonOf } from "./JobReasons.rules.ts"
import type { JobReason } from "./Pressure.schema.ts"

/**
 * The window's jobs, each asked one with its id where GitHub gave it, the reasons read by job id, and the calls made.
 *
 * @category models
 */
export interface JobReasonsRead {
  readonly jobs: ReadonlyArray<WorkflowJob>
  readonly reasons: HashMap.HashMap<number, JobReason>
  readonly made: number
}

/** The same job in two readings of one run: its name and the instant it ended. */
const sameJob =
  (one: WorkflowJob) =>
  (other: WorkflowJob): boolean =>
    one.name === other.name && O.makeEquivalence(DateTime.Equivalence)(one.completed_at, other.completed_at)

/**
 * The reasons of the jobs `asked` picks from the runs read.
 *
 * **Details**
 *
 * A run kept before the cache held job ids is listed again, once, to find them. A job is matched by its name and its
 * end, so a job of an attempt GitHub no longer lists gets no id. A call that is over the allowance is not made, a
 * failed read leaves its job without a reason, and a 403 ends the reading. The report counts each such job as unknown.
 *
 * @category programs
 */
export const jobReasonsIn = Effect.fn("Check.jobReasonsIn")(function* (input: {
  readonly repository: string
  readonly reads: ReadonlyArray<RunRead>
  readonly asked: (job: WorkflowJob) => boolean
  readonly allowed: number
}): Effect.fn.Return<JobReasonsRead, never, CiGitHub> {
  const github = yield* CiGitHub
  const { repository, reads, asked, allowed } = input
  const left = yield* Ref.make(allowed)
  const made = yield* Ref.make(0)

  const spend = Effect.fnUntraced(function* <Value>(
    call: Effect.Effect<Value, RepoError>
  ): Effect.fn.Return<O.Option<Value>> {
    const may = yield* Ref.modify(left, (calls) => [calls > 0, Math.max(0, calls - 1)])
    if (!may) return O.none()
    yield* Ref.update(made, Num.increment)
    return yield* call.pipe(
      ghAgain,
      Effect.asSome,
      Effect.catch((failure) =>
        Ref.update(left, (calls) => (/\b403\b/.test(failure.message) ? 0 : calls)).pipe(Effect.as(O.none<Value>()))
      )
    )
  })

  const withIds = Effect.fnUntraced(function* (read: RunRead): Effect.fn.Return<ReadonlyArray<WorkflowJob>> {
    const missing = A.some(read.jobs, (job) => asked(job) && O.isNone(job.id))
    if (!missing) return read.jobs
    const listed = yield* spend(github.jobsOf(RunRef.make({ repository, id: read.run.id })))
    const fresh = O.getOrElse(listed, () => A.empty<WorkflowJob>())
    return A.map(read.jobs, (job) => {
      const id = O.flatMap(A.findFirst(fresh, sameJob(job)), (found) => found.id)
      return WorkflowJob.make(Struct.assign(job, { id: O.orElse(job.id, () => id) }))
    })
  })

  const reasonOf = Effect.fnUntraced(function* (
    jobId: number
  ): Effect.fn.Return<O.Option<readonly [number, JobReason]>> {
    const annotations = yield* spend(github.jobAnnotations({ repository, jobId }))
    return O.map(annotations, (said) => [jobId, jobReasonOf(said)] as const)
  })

  const runs = yield* Effect.forEach(reads, withIds, { concurrency: ghAtOnce })
  const jobs = A.flatten(runs)
  const ids = pipe(
    jobs,
    A.filter(asked),
    A.map((job) => job.id),
    A.getSomes
  )
  const answered = yield* Effect.forEach(ids, reasonOf, { concurrency: ghAtOnce })
  const calls = yield* Ref.get(made)
  return { jobs, reasons: HashMap.fromIterable(A.getSomes(answered)), made: calls }
})
