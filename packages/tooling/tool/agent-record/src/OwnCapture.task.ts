/**
 * What one run captures of the person's own Claude Code threads, from reading every session to noting what was taken.
 *
 * **Gotchas**
 *
 * The one thing not to break: a session is noted as captured only after its files are in the outbox, so a run that stops
 * takes it again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import type { OwnerList } from "@beep/agent-record-model/Owner"
import type { SourceReaderShape } from "@beep/agent-record-model/SourceReader"

import type { LedgerUnreadable, OutboxUnwritable, ViewStopped } from "./AgentRecordTool.errors.ts"
import { CaptureStopped } from "./AgentRecordTool.errors.ts"
import type { CaptureSummary } from "./Capture.task.ts"
import { readLedger } from "./Capture.task.ts"
import type { CapturePlan } from "./CapturePlan.task.ts"
import { planCapture } from "./CapturePlan.task.ts"
import { CapturedSessions } from "./CapturedSessions.schema.ts"
import { makeClaudeCodeReader } from "./ClaudeCodeReader.service.ts"
import type { KeptReadings } from "./FileReadings.task.ts"
import { keepReadings, readAnew, readBy } from "./FileReadings.task.ts"
import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import type { MachineThreads } from "./OwnThreads.task.ts"
import { machineThreads } from "./OwnThreads.task.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"

/**
 * One run over the person's own threads, ready to be captured
 *
 * @category models
 */
export interface OwnCapture {
  readonly read: MachineThreads
  readonly plan: CapturePlan
  readonly reader: SourceReaderShape
  /** Note what was taken, for the next run. It is for after the capture. */
  readonly note: Effect.Effect<void, CaptureStopped, FileSystem.FileSystem | Path.Path>
}

/** The readings that earlier runs kept, or none while the code that reads has changes that are not committed. */
const readingsIn = Effect.fn("OwnCapture.readingsIn")(function* (input: {
  readonly data: string
  readonly home: string
  readonly list: OwnerList
  readonly models: PrivateModelList
}): Effect.fn.Return<
  KeptReadings,
  ViewStopped | S.SchemaError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  const { data, ...settings } = input
  const path = yield* Path.Path
  const madeBy = yield* readBy({ ...settings, code: import.meta.dirname })
  return yield* O.match(madeBy, {
    onNone: () => Effect.succeed({ readings: readAnew, save: Effect.void }),
    onSome: (made) => keepReadings({ folder: path.join(data, "readings"), madeBy: made })
  })
})

/** The sessions that earlier runs captured, by the file in the capture folder, or none before the first run. */
const readCaptured = Effect.fn("OwnCapture.readCaptured")(function* (
  file: string
): Effect.fn.Return<CapturedSessions, PlatformError.PlatformError | S.SchemaError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const isThere = yield* fs.exists(file)
  if (!isThere) return CapturedSessions.nothing
  return yield* Effect.flatMap(fs.readFileString(file), CapturedSessions.FromJson.decodeEffect)
})

const stopped = (error: { readonly message: string }): CaptureStopped => CaptureStopped.make({ reason: error.message })

/**
 * Read every Claude Code session of this machine and plan what this run captures of the person's own.
 *
 * @see {@link planCapture} for what is taken
 * @category programs
 */
export const ownCapture = Effect.fn("agents.ownCapture")(function* (input: {
  readonly home: string
  /** The folder the outbox, the ledger and the notes of earlier runs are kept in. */
  readonly data: string
  readonly enrollment: LocalEnrollment
  readonly list: OwnerList
  readonly models: PrivateModelList
  readonly refused: Pick<RefusedSessions, "entries">
  /** The folders of projects to read in the place of every one on this machine. */
  readonly chosen: ReadonlyArray<string>
}): Effect.fn.Return<
  OwnCapture,
  Config.ConfigError | CaptureStopped | LedgerUnreadable | OutboxUnwritable | SourceUnreadable | ViewStopped,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  const { home, data, enrollment, list, models, refused, chosen } = input
  const path = yield* Path.Path
  const capturedFile = path.join(data, "captured.json")
  const noted = yield* readCaptured(capturedFile).pipe(Effect.mapError(stopped))
  const ledger = yield* readLedger(data)
  // Without a ledger no capture stands behind the notes, so everything is taken again.
  const captured = A.isReadonlyArrayEmpty(ledger.entries) ? CapturedSessions.nothing : noted
  const { readings, save } = yield* readingsIn({ data, home, list, models }).pipe(Effect.mapError(stopped))
  const read = yield* machineThreads({ home, list, models, chosen, readings })
  const plan = yield* planCapture({ read, enrollment, list, captured, ledger, refused })
  // Kept before the capture too, so that a run stopped in it has not read everything for nothing.
  yield* save.pipe(Effect.mapError(stopped))
  const claude = yield* makeClaudeCodeReader({ plan, models, readings })

  const note = Effect.gen(function* () {
    const held = yield* claude.heldBack
    const now = yield* DateTime.now
    const text = yield* pipe(
      captured,
      CapturedSessions.noting({
        sessions: A.filter(plan.sessions, ({ session }) => !HashSet.has(held, session)),
        // A daily run that left threads for the next one is not done, so the next one is daily too.
        dailyAt: plan.isDaily && plan.later === 0 ? O.some(now) : captured.dailyAt
      }),
      CapturedSessions.FromJson.encodeEffect
    )
    yield* savePrivateFile({ file: capturedFile, text })
    yield* save
  }).pipe(Effect.scoped, Effect.mapError(stopped))

  return { read, plan, reader: claude.reader, note }
})

/**
 * A run's summary with the sessions that never came to its reader counted too.
 *
 * @category converting
 */
export const countingAll =
  ({ plan, read }: Pick<OwnCapture, "plan" | "read">) =>
  (summary: CaptureSummary): CaptureSummary =>
    Struct.assign(summary, {
      unjudged: summary.unjudged + plan.unnamed.length,
      withheld: summary.withheld + read.withheld,
      sourceGone: summary.sourceGone + read.sourceGone,
      waiting: summary.waiting + read.waiting
    })

/**
 * One line for each kind of session that this run left, but none for a kind there was nothing of.
 *
 * **Details**
 *
 * The folders are for the person at this machine, who can give their repositories a name.
 *
 * @category converting
 */
export const leftLines = ({ plan, read }: Pick<OwnCapture, "plan" | "read">): ReadonlyArray<string> => {
  const unread = O.match(read.others, { onNone: () => 0, onSome: ({ places }) => places.length })
  const left = A.flatMap(
    [
      [plan.later, `Threads of yours that wait for the next run, as this one was full: ${plan.later}.`],
      [plan.active, `Threads of yours that are still active, taken once quiet or a day has passed: ${plan.active}.`],
      [plan.refused, `Sessions of yours that were erased from the store, so left out: ${plan.refused}.`],
      [plan.unlisted, `Sessions of yours that wait because their files could not be listed: ${plan.unlisted}.`],
      [plan.elsewhere, `Sessions captured before that belong to another store now: ${plan.elsewhere}.`],
      [read.unreadFiles, `Transcripts that could not be read: ${read.unreadFiles}.`],
      [unread, `Places that hold threads and were not read: ${unread}. "agents owners" names them.`]
    ] as const,
    ([count, line]) => (count === 0 ? [] : [line])
  )
  const unnamed = A.map(A.dedupe(plan.unnamed), (folder) => `No name for the repository of: ${folder}`)
  const unlisted = A.filterMap(read.places, ({ folder, sessions }) =>
    sessions.pipe(
      Result.flip,
      Result.map(() => `Could not be listed, so none of your sessions is taken: ${folder}`)
    )
  )
  return A.flatten([left, unlisted, unnamed])
}
