/**
 * `orchestrator ready`: read every open pull request, `main`'s last push and night runs and the role's record, once
 * each, and list what is ready and what blocks the rest; and with `--queue`, send every ready one through the merge
 * gate, one after another.
 *
 * **Details**
 *
 * Must not break: `--queue` submits a pull request only when a read made just before finds no blocker, and it submits
 * the head that read gave. The merge is `fencedMerge`, the code `pr merge` runs, so nothing here weakens the fence or
 * the gate. Only the role's holder may use it, and that is settled before GitHub is read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { CheckFailed } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import type { Line } from "../../Report.schema.ts"
import { emit } from "../../Report.schema.ts"
import type { MergeCheck } from "../Pr/MergeCheck.service.ts"
import { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { MainRun } from "../Pr/PrMerge.schema.ts"
import type { PrNumber } from "../Pr/Provenance.schema.ts"
import { detectSession } from "../Pr/Session.task.ts"
import type { SessionSources } from "../Pr/SessionSources.service.ts"
import { frozenFiles } from "./FrozenFiles.data.ts"
import { fencedMerge } from "./MergeFence.task.ts"
import { blockersOf, readyLines, readyRowOf, readyRows, submissionLine, thawedOf } from "./Ready.rules.ts"
import type { ReadyPull } from "./Ready.schema.ts"
import { OrchestratorReady, ReadyBlocker, ReadySubmission } from "./Ready.schema.ts"
import { ReadyGitHub } from "./ReadyGitHub.service.ts"
import { holdsRole, roleSentence, whoHolds } from "./Role.rules.ts"
import { RoleStore } from "./RoleStore.service.ts"
import { recordRead } from "./Sweep.task.ts"

const noRun = () => MainRun.cases.None.make({})

/** `main`'s two runs as the rules weigh them: both, or why one could not be read. */
const mainRead = (ask: {
  readonly push: Result.Result<MainRun, RepoError>
  readonly night: Result.Result<MainRun, RepoError>
}) =>
  Result.all({ push: ask.push, night: ask.night }).pipe(
    Result.mapError((failed) => `main's runs could not be read: ${failed.message}`)
  )

/** What the list was made from, which the queue weighs a pull request read again against. */
type ReadyPass = {
  readonly report: OrchestratorReady
  readonly main: ReturnType<typeof mainRead>
}

/** Reads GitHub and the role's record once each and weighs every open pull request. */
const readyPass = Effect.fn("Orchestrator.readyPass")(function* (): Effect.fn.Return<
  ReadyPass,
  never,
  ReadyGitHub | MergeGitHub | RoleStore
> {
  const github = yield* ReadyGitHub
  const merge = yield* MergeGitHub
  const now = yield* DateTime.now
  const pulls = yield* Effect.result(github.openPulls)
  const push = yield* Effect.result(merge.mainRun)
  const night = yield* Effect.result(merge.nightRun)
  const record = yield* recordRead
  const main = mainRead({ push, night })
  const report = OrchestratorReady.make({
    at: now,
    rows: pulls.pipe(
      Result.getOrElse(() => A.empty<ReadyPull>()),
      A.map((pull) => readyRowOf({ pull, frozen: frozenFiles, now, main, record }))
    ),
    mainPush: Result.getOrElse(push, noRun),
    night: Result.getOrElse(night, noRun),
    unavailable: [
      ...(Result.isFailure(push) ? ["Push" as const] : []),
      ...(Result.isFailure(night) ? ["Night" as const] : [])
    ],
    thawed: thawedOf({ frozen: frozenFiles, now }),
    listSaid: pulls.pipe(
      Result.getFailure,
      O.map((failed) => failed.message)
    )
  })
  return { report, main }
})

/**
 * `orchestrator ready`: every open pull request as ready, or with everything that blocks it and its owner; the merge
 * queue; and `main`'s last push and night runs. Writes nothing.
 *
 * @category programs
 */
export const orchestratorReady = Effect.fn("Orchestrator.ready")(function* (): Effect.fn.Return<
  OrchestratorReady,
  never,
  ReadyGitHub | MergeGitHub | RoleStore
> {
  const pass = yield* readyPass()
  return pass.report
})

const refusedQueue = (sentence: string) => RepoError.make({ path: "orchestrator ready", message: sentence })

/** Goes on when this session holds the role now, and fails naming who does otherwise. */
const holderOnly = Effect.fn("Orchestrator.holderOnly")(function* (): Effect.fn.Return<
  void,
  RepoError,
  RoleStore | SessionSources
> {
  const store = yield* RoleStore
  const detected = yield* detectSession
  const tip = yield* Effect.mapError(store.read, (failed) =>
    refusedQueue(
      `Refused: the orchestrator role's record could not be read, so --queue submits nothing: ${failed.said}`
    )
  )
  const now = yield* DateTime.now
  if (O.isSome(holdsRole({ me: detected.facts, current: tip.record, now }))) return
  return yield* refusedQueue(
    `Refused: only the holder of the orchestrator role may use --queue. ${tip.record.pipe(whoHolds(now), roleSentence).text}`
  )
})

/** Reads one pull request again and submits the head it read, or says what blocks it now. */
const submitted = Effect.fn("Orchestrator.submitted")(function* (ask: {
  readonly number: PrNumber
  readonly main: ReadyPass["main"]
}): Effect.fn.Return<ReadySubmission, never, ReadyGitHub | MergeGitHub | MergeCheck | RoleStore | SessionSources> {
  const { number, main } = ask
  const github = yield* ReadyGitHub
  const read = yield* Effect.result(github.pull(number))
  if (Result.isFailure(read))
    return ReadySubmission.cases.NowBlocked.make({
      number,
      blockers: A.of(ReadyBlocker.cases.NotKnown.make({ said: read.failure.message }))
    })
  const now = yield* DateTime.now
  const pull = read.success
  const blockers = blockersOf({ pull, frozen: frozenFiles, now, main })
  if (A.isReadonlyArrayNonEmpty(blockers)) return ReadySubmission.cases.NowBlocked.make({ number, blockers })
  return yield* fencedMerge({ number, wait: false, head: O.some(pull.head) }).pipe(
    Effect.match({
      onFailure: (failed) => ReadySubmission.cases.Refused.make({ number, said: failed.message }),
      onSuccess: (said) => ReadySubmission.cases.Queued.make({ number, said })
    })
  )
})

/**
 * `orchestrator ready --queue`: prints the list, then sends each ready pull request through the merge gate, one after
 * another, printing what became of each. A refusal of one does not stop the rest; it makes the command fail at the
 * end. It does not wait for the merge queue.
 *
 * @category programs
 */
export const orchestratorQueue = Effect.fn("Orchestrator.queue")(function* (): Effect.fn.Return<
  void,
  CheckFailed | RepoError,
  ReadyGitHub | MergeGitHub | MergeCheck | RoleStore | SessionSources
> {
  yield* holderOnly()
  const { report, main } = yield* readyPass()
  yield* emit<Line>(identity)(readyLines(report))
  const printed = yield* Effect.forEach(
    readyRows(report.rows),
    (row) =>
      submitted({ number: row.number, main }).pipe(
        Effect.flatMap((done) => Effect.result(emit(submissionLine)([done])))
      ),
    { concurrency: 1 }
  )
  yield* Effect.fromResult(Result.all(printed))
})
