/**
 * Plan an erase from the evidence as it is now and journal it on the Worker. Evidence that arrives meanwhile makes it
 * plan again, and nothing is journaled unless every session of the command can be erased.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Sha256 } from "@beep/agent-record-model/Common"
import type { EraseEdit, EraseStatus } from "@beep/agent-record-model/EraseApi"
import { EraseBatch } from "@beep/agent-record-model/EraseApi"

import type { RefusalsStopped } from "./AgentRecordTool.errors.ts"
import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import { SessionPlan, partlyStored, planSession } from "./Erase.rules.ts"
import type { EraseHold } from "./EraseHold.task.ts"
import { holdBeforeStart, liftAfterStop, passListed, pauseFor, sayStillHeld } from "./EraseHold.task.ts"
import type { EraseSnapshot } from "./EraseSnapshot.task.ts"
import { eraseSnapshot } from "./EraseSnapshot.task.ts"
import type { EraseJob } from "./EraseWords.rules.ts"
import { nameOfJob, nothingFound, planRefusal, sessionOfJob } from "./EraseWords.rules.ts"
import { fingerprintEdits } from "./FingerprintErase.task.ts"
import { forgetMessages } from "./Messages.task.ts"
import { heldRefusals } from "./RefusedSessions.task.ts"
import type { remote } from "./Transfer.task.ts"

type Failure = Config.ConfigError | PlatformError.PlatformError | RebuildStopped | RefusalsStopped
type Services =
  | Digest.Digest
  | SecureRandom.SecureRandom
  | HttpClient.HttpClient
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner
type Client = Effect.Success<ReturnType<typeof remote>>["erase"]

const stop = (reason: string) => RebuildStopped.make({ reason })
const unauthorized = "Could not authorize erase. Check the dedicated erase credential and its operator binding."

/**
 * One erase command at work on one store.
 *
 * @category models
 */
export interface EraseRun {
  readonly client: Client
  readonly kept: string
  /** This machine's folder for the messages of the store's sessions. */
  readonly messages: string
  readonly reason: string
  readonly hold: EraseHold
}

/**
 * An erase that the Worker has journaled, with the files whose holes its plan passed.
 *
 * @category models
 */
export interface StartedErase {
  readonly job: EraseJob
  readonly operation: Sha256
  readonly gaps: ReadonlyArray<string>
}

/**
 * What one start leaves of a command's jobs.
 *
 * **Details**
 *
 * `left` are still to start, and `gone` were erased before. Nothing is `started` only when every job was `gone`.
 *
 * @category models
 */
export interface NextErase {
  readonly started: O.Option<StartedErase>
  readonly left: ReadonlyArray<EraseJob>
  readonly gone: ReadonlyArray<EraseJob>
}

/** A job whose edits are known. */
interface PlannedErase {
  readonly job: EraseJob
  readonly edits: A.NonEmptyReadonlyArray<EraseEdit>
  readonly gaps: ReadonlyArray<string>
}

/** A session that has nothing to erase, with the plan that says why. */
interface UnplannedErase {
  readonly job: EraseJob
  readonly plan: SessionPlan
}

/**
 * How one attempt to start ended. `Again` asks for a new plan. `Unconfirmed` cannot say whether a journal exists for its
 * job.
 */
type Attempt = Data.TaggedEnum<{
  readonly Done: { readonly next: NextErase }
  readonly Again: {}
  readonly Unconfirmed: { readonly job: EraseJob }
}>
const Attempt = Data.taggedEnum<Attempt>()

/** The Worker's state, unless it is at work on an erase that is none of these requests. */
const ownState = ({
  state,
  requests
}: {
  readonly state: EraseStatus
  readonly requests: ReadonlyArray<Sha256>
}): Effect.Effect<EraseStatus, RebuildStopped> =>
  state.operation === undefined || A.some(requests, (request) => request === state.request)
    ? Effect.succeed(state)
    : Effect.fail(stop("Another erase is unfinished. Resume its original command first."))

/**
 * What the Worker is erasing now. An erase that is none of these requests stops the command.
 *
 * @category programs
 */
export const eraseState = (input: {
  readonly client: Client
  readonly requests: ReadonlyArray<Sha256>
}): Effect.Effect<EraseStatus, RebuildStopped> =>
  input.client.status().pipe(
    Effect.mapError(() => stop(unauthorized)),
    Effect.flatMap((state) => ownState({ state, requests: input.requests }))
  )

/** Plan one job. A session with nothing to erase gives the reason, for the whole command to judge. */
const planJob = Effect.fnUntraced(function* ({
  run,
  snapshot,
  job
}: {
  readonly run: EraseRun
  readonly snapshot: EraseSnapshot
  readonly job: EraseJob
}): Effect.fn.Return<Result.Result<PlannedErase, UnplannedErase>, Failure, Services> {
  const { fingerprint } = job.target
  if (fingerprint !== undefined) {
    const { edits, gaps } = yield* fingerprintEdits({ snapshot, target: fingerprint })
    if (!A.isReadonlyArrayNonEmpty(edits)) {
      // The secret may have left the store in another machine's erase, and still stand in what was gathered here before.
      yield* forgetMessages(run.messages)
      return yield* stop(nothingFound(gaps))
    }
    return Result.succeed({ job, edits, gaps })
  }
  const target = yield* Effect.fromOption(sessionOfJob(job), () => stop("A session target is required."))
  const copy = yield* heldRefusals(run.hold.url)
  const listed = O.match(copy, { onNone: () => ({ entries: [] }), onSome: ({ list }) => list })
  const plan = planSession({ target, captures: snapshot.captures, objects: snapshot.objects, listed })
  if (!SessionPlan.$is("Ready")(plan)) return Result.fail({ job, plan })
  // The request stays the one of the flags as typed, so that the same command finds the journal again.
  const chosen = Struct.assign(job, { target: { erased: plan.erased, fingerprint: undefined } })
  return Result.succeed({ job: chosen, edits: plan.edits, gaps: [] })
})

/** What the Worker says after a start that failed, or nothing when it gives no answer. */
const askAfter = ({ run, batch }: { readonly run: EraseRun; readonly batch: EraseBatch }) =>
  run.client.status().pipe(
    Effect.option,
    Effect.flatMap((answer) =>
      answer.pipe(
        O.map((state) => ownState({ state, requests: [batch.request] })),
        Effect.transposeOption
      )
    )
  )

/** What a conflict means when no erase is journaled: evidence that arrived since the plan, or a plan refused. */
const afterConflict = (input: {
  readonly state: EraseStatus
  readonly batch: EraseBatch
}): Effect.Effect<Attempt, RebuildStopped> =>
  input.state.revision === input.batch.revision
    ? Effect.fail(stop("The Worker refused the plan, although the evidence had not changed. No erase started."))
    : Effect.succeed(Attempt.Again())

/** Find out whether a start that failed was stored all the same. */
const afterFailedStart = Effect.fnUntraced(function* (input: {
  readonly run: EraseRun
  readonly batch: EraseBatch
  readonly conflict: boolean
  readonly started: StartedErase
  readonly rest: Pick<NextErase, "left" | "gone">
}): Effect.fn.Return<Attempt, RebuildStopped> {
  const { run, batch, conflict, started, rest } = input
  // Another run of this same command can have journaled the request under its own operation.
  const journaled = O.flatMap((state: EraseStatus) =>
    O.map(O.fromUndefinedOr(state.operation), (operation) =>
      Attempt.Done({ next: { ...rest, started: O.some(Struct.assign(started, { operation })) } })
    )
  )
  const state = yield* askAfter({ run, batch })
  const now = journaled(state)
  if (O.isSome(now)) return now.value
  if (conflict && O.isSome(state)) return yield* afterConflict({ state: state.value, batch })
  // The Worker may still be at work on the request whose answer was lost.
  yield* pauseFor(run.hold)
  const later = yield* askAfter({ run, batch })
  return later.pipe(
    journaled,
    O.getOrElse(() => Attempt.Unconfirmed({ job: started.job }))
  )
})

/** Send one planned erase to the Worker's journal. */
const journal = Effect.fnUntraced(function* (input: {
  readonly run: EraseRun
  readonly planned: PlannedErase
  readonly revision: Sha256
  readonly rest: Pick<NextErase, "left" | "gone">
}): Effect.fn.Return<Attempt, Failure, Services> {
  const { run, revision, rest } = input
  const { job, edits, gaps } = input.planned
  const digest = yield* Digest.Digest
  const nonce = yield* SecureRandom.SecureRandom.use((r) => r.uuidV4())
  const id = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(nonce))
  const operation = Sha256.make(id)
  const { erased } = job.target
  const batch = EraseBatch.make({ operation, request: job.request, revision, erased, reason: run.reason, edits })
  const started = { job, operation, gaps }
  const failed = (conflict: boolean) => afterFailedStart({ run, batch, conflict, started, rest })
  return yield* run.client.start({ payload: batch }).pipe(
    Effect.as(Attempt.Done({ next: { ...rest, started: O.some(started) } })),
    Effect.catchTags(
      {
        // The Worker checks the credential before anything else, so nothing was stored.
        Unauthorized: () => Effect.fail(stop(unauthorized)),
        Conflict: () => failed(true)
      },
      () => failed(false)
    )
  )
})

interface AttemptInput {
  readonly run: EraseRun
  readonly jobs: ReadonlyArray<EraseJob>
  /** Whether a run that is only partly stored is a reason to plan again. */
  readonly patient: boolean
  /** Whether the command has erased something already. */
  readonly begun: boolean
}

/** The erase that another run of this command journaled after this one had looked for it. */
const ownJournal = ({
  jobs,
  state
}: {
  readonly jobs: ReadonlyArray<EraseJob>
  readonly state: EraseStatus
}): O.Option<NextErase> =>
  O.flatMap(O.fromUndefinedOr(state.operation), (operation) => {
    const [mine, left] = A.partition(jobs, (job) =>
      job.request === state.request ? Result.succeed({ job, operation, gaps: A.empty<string>() }) : Result.fail(job)
    )
    return O.map(A.head(mine), (started) => ({ started: O.some(started), left, gone: [] }))
  })

/** Look for an erase of these jobs that is under way already. An erase of another command stops this one. */
const findOwn = ({
  run,
  jobs
}: Pick<AttemptInput, "run" | "jobs">): Effect.Effect<
  { readonly own: O.Option<NextErase>; readonly revision: Sha256 | undefined },
  RebuildStopped
> =>
  Effect.map(eraseState({ client: run.client, requests: A.map(jobs, ({ request }) => request) }), (state) => ({
    own: ownJournal({ jobs, state }),
    revision: state.revision
  }))

/** Read the evidence, plan every job, and journal the first. */
const attemptStart = Effect.fnUntraced(function* ({
  run,
  jobs,
  patient,
  begun
}: AttemptInput): Effect.fn.Return<Attempt, Failure, Services | Scope.Scope> {
  const { own, revision } = yield* findOwn({ run, jobs })
  if (O.isSome(own)) return Attempt.Done({ next: own.value })
  if (revision === undefined) return yield* stop("The Worker did not supply an evidence revision. No erase started.")
  const snapshot = yield* eraseSnapshot({ url: run.hold.url, kept: run.kept })
  const partly = snapshot.objects.pipe(HashMap.keys, partlyStored)
  if (patient && A.isReadonlyArrayNonEmpty(partly)) return Attempt.Again()
  const plans = yield* Effect.forEach(jobs, (job) => planJob({ run, snapshot, job }), { concurrency: 1 })
  const [ready, unplanned] = A.separate(plans)
  yield* passListed({
    hold: run.hold,
    jobs: A.map(
      A.filter(unplanned, ({ plan }) => SessionPlan.$is("Gone")(plan)),
      ({ job }) => job
    )
  })
  const refusals = A.filterMap(
    unplanned,
    Filter.fromPredicateOption(({ job, plan }) =>
      planRefusal({ plan, named: job.named, begun: begun || A.isReadonlyArrayNonEmpty(ready) })
    )
  )
  if (A.isReadonlyArrayNonEmpty(refusals)) return yield* stop(A.headNonEmpty(refusals))
  const gone = A.map(unplanned, ({ job }) => job)
  const left = A.map(ready, ({ job }) => job)
  if (!A.isReadonlyArrayNonEmpty(ready)) {
    // Another run of this command may have removed these sessions since, and not have finished.
    const now = yield* findOwn({ run, jobs })
    return Attempt.Done({ next: O.getOrElse(now.own, () => ({ started: O.none(), left, gone })) })
  }
  // On the list before anything is removed, so that a command killed after this lets no line back in.
  yield* holdBeforeStart({ hold: run.hold, jobs: left })
  // Gone before the erase is journaled, so that a command killed after this leaves no erased word on this machine.
  yield* forgetMessages(run.messages)
  return yield* journal({
    run,
    planned: A.headNonEmpty(ready),
    revision,
    rest: { left: A.drop(left, 1), gone }
  })
})

/** Try to start until it is journaled or the attempts are used up. The job at work when the Worker's state is not known. */
const tryStart = Effect.fnUntraced(function* (
  input: AttemptInput & { readonly attempts: number }
): Effect.fn.Return<Result.Result<NextErase, EraseJob>, Failure, Services> {
  const { run, attempts } = input
  const last = attempts === 1
  const attempt = yield* attemptStart({ ...input, patient: input.patient && !last }).pipe(Effect.scoped)
  if (Attempt.$is("Done")(attempt)) return Result.succeed(attempt.next)
  if (Attempt.$is("Unconfirmed")(attempt)) return Result.fail(attempt.job)
  if (last)
    return yield* stop(
      "New evidence arrived each time this erase was planned. Wait until no machine is sending, then run this again. No erase started."
    )
  yield* Effect.logWarning("Evidence is still arriving. Planning again shortly.")
  yield* pauseFor(run.hold)
  return yield* tryStart({ ...input, attempts: attempts - 1 })
})

/**
 * Go on with the erase that another run of this command has under way, or stop with the error. The hold is shared with
 * that run, so it is lifted only when the Worker says that there is none.
 */
const afterStop = ({
  run,
  jobs,
  error
}: Pick<AttemptInput, "run" | "jobs"> & { readonly error: Failure }): Effect.Effect<
  Result.Result<NextErase, EraseJob>,
  Failure,
  Services
> =>
  run.client.status().pipe(
    Effect.matchEffect({
      onFailure: () => Effect.andThen(sayStillHeld(run.hold), Effect.fail(error)),
      onSuccess: (state) =>
        O.match(ownJournal({ jobs, state }), {
          onNone: () => Effect.andThen(liftAfterStop(run.hold), Effect.fail(error)),
          onSome: (next) =>
            Effect.logWarning(
              "Another run of the same command started this erase, and this one goes on with it. If it erases a secret, only that other run can name the files with a hole."
            ).pipe(Effect.as(Result.succeed(next)))
        })
    })
  )

/**
 * Start the erase of the first job that is still stored.
 *
 * **Details**
 *
 * Every job is planned each time, and one that cannot be erased stops them all before anything is journaled. A stop
 * lifts the hold, unless another run of the same command has an erase under way: that one is taken over, since the two
 * share the hold. When the Worker's state is not known the hold stays, since the erase may have started.
 *
 * @category programs
 */
export const startNext = Effect.fn("agents.startNextErase")(function* (
  input: AttemptInput
): Effect.fn.Return<NextErase, Failure, Services> {
  const { hold } = input.run
  const next = yield* tryStart({ ...input, attempts: 3 }).pipe(Effect.catch((error) => afterStop({ ...input, error })))
  if (Result.isSuccess(next)) {
    const { started, gone } = next.success
    const begun = started.pipe(
      O.map(({ job }) => job),
      O.toArray
    )
    yield* passListed({ hold, jobs: A.appendAll(begun, gone) })
    return next.success
  }
  yield* passListed({ hold, jobs: [next.failure] })
  yield* sayStillHeld(hold)
  return yield* stop(
    `Could not confirm the erase journal, so it is not known whether the erase of ${nameOfJob(next.failure)} has begun. Rerun the same command to check its state.`
  )
})
