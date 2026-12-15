/**
 * Read-only follow-up of labelled proposals. The same enrolled repository, first-parent history,
 * rework command and main checks feed both this report and the outcome readers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Measure, loopLabel } from "@beep/agent-record-model/LoopProposal"
import type { CommitId } from "@beep/agent-record-model/Outcome"
import { PullState } from "@beep/agent-record-model/Outcome"

import { TransferStopped } from "./AgentRecordTool.errors.ts"
import type { EnrolledRepository, LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { LoopSettlement } from "./LoopSettlement.schema.ts"
import { pinnedRewrites, redMain } from "./OutcomeRates.task.ts"
import { forgeFor, mainTip, runOutcomeReader } from "./Outcomes.task.ts"
import { revertsOn } from "./ReplayCut.task.ts"
import { $I } from "./internal/identity.ts"

type Failure = TransferStopped | PlatformError.PlatformError | S.SchemaError
type Services = ChildProcessSpawner.ChildProcessSpawner | Path.Path

interface Request {
  readonly enrollment: LocalEnrollment
  readonly repository: string
  readonly file: string
}

/**
 * The read-only operation available to the settlement command.
 *
 * @category services
 */
export interface SettlementReaderShape {
  readonly read: (input: Request) => Effect.Effect<ReadonlyArray<LoopSettlement>, Failure, Services>
}

/**
 * Read the outcome of every labelled proposal for one enrolled repository.
 *
 * @category services
 */
export class SettlementReader extends Context.Service<SettlementReader, SettlementReaderShape>()(
  $I.id("SettlementReader")
) {}

interface History {
  readonly enrolled: EnrolledRepository
  readonly file: string
  readonly tip: CommitId
  readonly now: DateTime.Utc
  readonly history: ReadonlyArray<string>
  readonly reverts: O.Option<Readonly<Record<string, CommitId>>>
}

const mainMerge = ({ history, pull }: { readonly history: History; readonly pull: LoopSettlement.Pull }) => {
  if (pull.baseRefName !== "main") return O.none()
  return O.all({ commit: pull.mergeCommit, at: pull.mergedAt }).pipe(
    O.filter(({ commit }) => A.contains(history.history, commit.oid)),
    O.map(({ commit, at }) => ({ merge: commit.oid, mergedAt: DateTime.formatIso(at) }))
  )
}

const observe = (history: History) =>
  Effect.fn("loop.observe")(function* (pull: LoopSettlement.Pull): Effect.fn.Return<LoopSettlement, never, Services> {
    const { enrolled, file, tip } = history
    const { prediction, due } = LoopSettlement.schedule(pull)
    const proposal = { number: pull.number, state: pull.state, prediction, due }
    const pending = (status: LoopSettlement["status"]) =>
      LoopSettlement.make({
        ...proposal,
        status,
        rework: O.none(),
        red: O.none(),
        reverted: O.none()
      })
    if (!PullState.is.MERGED(pull.state)) return pending("Unmerged")
    if (O.isNone(due)) return pending("Invalid")
    if (DateTime.isLessThan(history.now, due.value)) return pending("Waiting")
    const commit = mainMerge({ history, pull })
    if (O.isNone(commit)) return pending("Unavailable")
    const { merge } = commit.value
    const row = yield* forgeFor(enrolled).observe(commit.value).pipe(Effect.option)
    if (!O.exists(row, (item) => O.contains(item.pullRequest, pull.number))) return pending("Unavailable")
    const path = yield* Path.Path
    const rewrites = yield* pinnedRewrites({
      cwd: path.resolve("."),
      repository: enrolled.repository,
      file,
      tip,
      merge
    }).pipe(Effect.option, Effect.map(O.flatten))
    const checks = O.map(row, (item) => A.filter(item.checks, (check) => Str.startsWith("main: ")(check.name)))
    return LoopSettlement.make({
      ...proposal,
      status: "Observed",
      rework: O.map(rewrites, A.isReadonlyArrayNonEmpty),
      red: O.flatMap(checks, redMain),
      reverted: O.map(history.reverts, (reverts) => R.has(reverts, merge))
    })
  })

const readProposals = Effect.fn("loop.settle")(function* (
  input: Request
): Effect.fn.Return<ReadonlyArray<LoopSettlement>, Failure, Services> {
  const selected = A.findFirst(input.enrollment.repositories, (repo) => repo.repository === input.repository)
  if (O.isNone(selected)) return yield* TransferStopped.make({ reason: "Repository is outside enrollment." })
  const enrolled = selected.value
  const cwd = enrolled.clones[0]
  const tip = yield* mainTip(enrolled)
  const pulls = yield* runOutcomeReader({
    program: "gh",
    cwd,
    args: [
      "pr",
      "list",
      "--repo",
      enrolled.repository,
      "--state",
      "all",
      "--label",
      loopLabel,
      "--limit",
      "1000",
      "--json",
      "number,state,body,baseRefName,mergedAt,mergeCommit"
    ]
  }).pipe(
    Effect.flatMap(LoopSettlement.Pulls.decodeEffect),
    Effect.mapError(() => TransferStopped.make({ reason: "Could not read labelled loop proposals." }))
  )
  if (pulls.length >= 1000)
    return yield* TransferStopped.make({
      reason: "The loop proposal listing reached its limit. Settlement cannot report partial coverage."
    })
  if (A.isReadonlyArrayEmpty(pulls)) return []
  const log = yield* runOutcomeReader({ program: "git", cwd, args: ["log", "--first-parent", "--format=%H", tip] })
  const reverts = yield* revertsOn({ clone: cwd, tip }).pipe(Effect.option)
  const now = yield* DateTime.now
  return yield* Effect.forEach(
    pulls,
    observe({ enrolled, file: input.file, tip, history: Str.split("\n")(log), reverts, now }),
    { concurrency: 1 }
  )
})

/**
 * Read only Git and the forge for the enrolled clone.
 *
 * @category layers
 */
export const settlementLive = Layer.sync(SettlementReader, () => {
  const read: SettlementReaderShape["read"] = readProposals
  return SettlementReader.of({ read })
})

const mark = (value: O.Option<boolean>) =>
  O.match(value, {
    onNone: () => "unknown",
    onSome: (yes) => (yes ? "yes" : "no")
  })

const predicted = (row: LoopSettlement) =>
  O.flatMap(row.prediction, (prediction) => (Measure.is.ReworkRate(prediction.expects) ? row.rework : row.red))

const line = (row: LoopSettlement): string => {
  const result = LoopSettlement.matchStatus(row.status, {
    Waiting: () => "not yet judged (observation window open)",
    Invalid: () => "not yet judged (prediction or merge date unavailable)",
    Unmerged: () => "not yet judged (no merge to judge)",
    Unavailable: () => "not yet judged (merge outcome unavailable)",
    Observed: () =>
      O.match(predicted(row), {
        onNone: () => "not yet judged",
        onSome: (failed) =>
          failed ? "targeted failure occurred on this merge" : "targeted failure not observed on this merge"
      })
  })
  const expected = O.match(row.prediction, {
    onNone: () => "prediction unknown",
    onSome: (prediction) =>
      `expected lower ${Measure.measureWords(prediction.expects)} by ${DateTime.formatIsoDateUtc(prediction.day)}`
  })
  const due = O.match(row.due, { onNone: () => "", onSome: (at) => `, eligible ${DateTime.formatIso(at)}` })
  return `#${row.number} ${row.state} · ${expected}${due} · reworked ${mark(row.rework)}, reverted ${mark(row.reverted)}, red main ${mark(row.red)} · ${result}`
}

/**
 * Report each prediction and the independent denominators. One merge cannot establish a rate change.
 *
 * @category formatting
 */
export const settlementLines = (rows: ReadonlyArray<LoopSettlement>): ReadonlyArray<string> => {
  const count = (marks: ReadonlyArray<O.Option<boolean>>) => {
    const known = A.getSomes(marks)
    return `${A.countBy(known, (hit) => hit)} of ${known.length} judged, ${marks.length - known.length} unknown`
  }
  return [
    ...A.map(rows, line),
    `Loop proposals: ${rows.length}. Predicted measure: ${A.countBy(rows, (row) => O.isNone(predicted(row)))} not yet judged.`,
    `Reworked: ${count(A.map(rows, (row) => row.rework))}. Reverted: ${count(A.map(rows, (row) => row.reverted))}. Red main: ${count(A.map(rows, (row) => row.red))}.`,
    "Individual outcomes cannot establish a rate change. Compare the coverage and cohorts in agents rates."
  ]
}
