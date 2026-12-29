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
import * as HashMap from "effect/HashMap"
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
import type { RepositoryName } from "@beep/agent-record-model/Common"
import type { OwnerList } from "@beep/agent-record-model/Owner"
import { PlacementRule } from "@beep/agent-record-model/Placement"
import type { SourceReaderShape } from "@beep/agent-record-model/SourceReader"

import type { LedgerUnreadable, OutboxUnwritable, ViewStopped } from "./AgentRecordTool.errors.ts"
import { CaptureStopped } from "./AgentRecordTool.errors.ts"
import type { CaptureSummary } from "./Capture.task.ts"
import { readLedger } from "./Capture.task.ts"
import type { CaptureLedger } from "./CaptureLedger.schema.ts"
import type { CapturePlan } from "./CapturePlan.task.ts"
import { planCapture } from "./CapturePlan.task.ts"
import type { CapturedSession } from "./CapturedSessions.schema.ts"
import { CapturedSessions } from "./CapturedSessions.schema.ts"
import { repositoriesCaptured, runFolders } from "./CapturedUnder.task.ts"
import { makeClaudeCodeReader } from "./ClaudeCodeReader.service.ts"
import type { KeptReadings } from "./FileReadings.task.ts"
import { keepReadings, readAnew, readBy } from "./FileReadings.task.ts"
import { Learnt, LearntSession } from "./Learnt.schema.ts"
import type { StillHeld } from "./Learnt.task.ts"
import { learntFiles, learntRemedy, readLearnt, saveLearnt } from "./Learnt.task.ts"
import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import type { MachineThreads } from "./OwnThreads.task.ts"
import { machineThreads } from "./OwnThreads.task.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import { sessionOf } from "./SessionFile.rules.ts"

/**
 * One run over the person's own threads, ready to be captured
 *
 * @category models
 */
export interface OwnCapture {
  readonly read: MachineThreads
  readonly plan: CapturePlan
  /** Whether the notes of earlier runs were damaged, so that every thread counts as changed. */
  readonly isWithoutNotes: boolean
  /** Whether threads were captured before and nothing is left of what was learnt about their owners. */
  readonly isLearningAnew: boolean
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
  readonly links: Learnt["links"]
}): Effect.fn.Return<
  KeptReadings,
  ViewStopped | S.SchemaError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  const { data, ...settings } = input
  const path = yield* Path.Path
  const madeBy = yield* readBy({ ...settings, code: path.dirname(import.meta.dirname) })
  return yield* O.match(madeBy, {
    onNone: () => Effect.succeed({ readings: readAnew, save: Effect.void }),
    onSome: (made) => keepReadings({ folder: path.join(data, "readings"), madeBy: made })
  })
})

/**
 * The sessions that earlier runs captured, by the file in the capture folder, or nothing where its text is damaged. The
 * notes only save work: without them each session is looked at again, and the ledger still says what was taken.
 */
const readCaptured = Effect.fn("OwnCapture.readCaptured")(function* (
  file: string
): Effect.fn.Return<O.Option<CapturedSessions>, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const isThere = yield* fs.exists(file)
  if (!isThere) return O.some(CapturedSessions.nothing)
  return yield* Effect.flatMap(fs.readFileString(file), (text) =>
    Effect.option(CapturedSessions.FromJson.decodeEffect(text))
  )
})

const stopped = (error: { readonly message: string }): CaptureStopped => CaptureStopped.make({ reason: error.message })

/** Whether an earlier run captured threads. Damaged notes tell so too, and so does a run that waits to be sent or was. */
const wasCaptured = Effect.fn("OwnCapture.wasCaptured")(function* ({
  data,
  ledger,
  noted
}: {
  readonly data: string
  readonly ledger: Pick<CaptureLedger, "entries">
  readonly noted: O.Option<CapturedSessions>
}): Effect.fn.Return<boolean, CaptureStopped, FileSystem.FileSystem | Path.Path> {
  if (A.isReadonlyArrayNonEmpty(ledger.entries)) return true
  const isNoted = O.match(noted, {
    onNone: () => true,
    onSome: ({ sessions }) => A.isReadonlyArrayNonEmpty(sessions)
  })
  if (isNoted) return true
  const runs = yield* runFolders(data).pipe(Effect.mapError(stopped))
  return A.isReadonlyArrayNonEmpty(runs)
})

/** Stop, because threads were captured before and nothing is left of what was learnt about their owners. */
const stopUnlearnt = Effect.fn("OwnCapture.stopUnlearnt")(function* (
  data: string
): Effect.fn.Return<never, CaptureStopped | ViewStopped, FileSystem.FileSystem | Path.Path> {
  const { file } = yield* learntFiles(data)
  const remedy = yield* learntRemedy(data)
  return yield* CaptureStopped.make({
    reason: `threads were captured before, and ${file}, which keeps what was learnt about their owners, is not there. A client's thread whose folder is gone could be taken for yours. ${remedy}`
  })
})

/** What was learnt, with the repository that each session is captured under. */
const withRepositories =
  (repositories: CapturePlan["repositories"]) =>
  (learnt: Learnt): Learnt =>
    Learnt.make(
      Struct.assign(learnt, {
        sessions: A.map(learnt.sessions, (one) =>
          LearntSession.make(
            Struct.assign(one, { repository: O.firstSomeOf([HashMap.get(repositories, one.session), one.repository]) })
          )
        )
      })
    )

/**
 * Read every Claude Code session of this machine and plan what this run captures of the person's own.
 *
 * **Gotchas**
 *
 * Call it, and all until its notes are made, while `holdRun` lets no other run work.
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
  /** Whether to go on where threads were captured before and nothing is left of what was learnt about their owners. */
  readonly mayLearnAnew: boolean
  /** The check of `holdRun`, run before anything is kept. */
  readonly stillHeld: StillHeld
}): Effect.fn.Return<
  OwnCapture,
  Config.ConfigError | CaptureStopped | LedgerUnreadable | OutboxUnwritable | SourceUnreadable | ViewStopped,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  const { home, data, enrollment, list, models, refused, chosen, mayLearnAnew, stillHeld } = input
  const path = yield* Path.Path
  const capturedFile = path.join(data, "captured.json")
  const noted = yield* readCaptured(capturedFile).pipe(Effect.mapError(stopped))
  const ledger = yield* readLedger(data)
  // Without a ledger no capture stands behind the notes, so everything is taken again.
  const captured = A.isReadonlyArrayEmpty(ledger.entries)
    ? CapturedSessions.nothing
    : O.getOrElse(noted, () => CapturedSessions.nothing)
  const kept = yield* readLearnt(data).pipe(Effect.mapError(stopped))
  const learnt = O.match(kept, { onNone: () => Learnt.nothing, onSome: (one) => one.learnt })
  const isLearningAnew = O.isNone(kept) && (yield* wasCaptured({ data, ledger, noted }))
  if (isLearningAnew && !mayLearnAnew) return yield* stopUnlearnt(data)
  const { readings, save } = yield* readingsIn({ data, home, list, models, links: learnt.links }).pipe(
    Effect.mapError(stopped)
  )
  const read = yield* machineThreads({ home, list, models, chosen, readings, learnt })
  const isNameKept = HashSet.fromIterable(
    A.flatMap(read.learnt.sessions, ({ session, repository }) => (O.isSome(repository) ? [session] : []))
  )
  // The manifests are read only where some session's repository is known from nowhere else.
  const under = A.every(ledger.entries, ({ file }) =>
    O.exists(sessionOf({ harness: "ClaudeCode", file }), (session) => HashSet.has(isNameKept, session))
  )
    ? HashMap.empty<string, RepositoryName>()
    : yield* repositoriesCaptured(data)
  const plan = yield* planCapture({ read, enrollment, list, captured, ledger, refused, under })
  // Kept before the capture too, so that a run stopped in it has not read everything for nothing.
  yield* stillHeld.pipe(Effect.andThen(save), Effect.mapError(stopped))
  // Before the capture as well: what is captured now stays under its repository also when its folder is gone by the next
  // run. Asked again, because another run can have begun while a machine slept over the readings.
  yield* stillHeld.pipe(
    Effect.andThen(saveLearnt({ data, learnt: withRepositories(plan.repositories)(read.learnt), before: kept })),
    Effect.mapError(stopped)
  )
  const claude = yield* makeClaudeCodeReader({ plan, models, readings })

  const note = Effect.gen(function* () {
    yield* stillHeld
    const held = yield* claude.heldBack
    const now = yield* DateTime.now
    const isHeld = ({ session }: CapturedSession) => HashSet.has(held, session)
    const text = yield* pipe(
      captured,
      CapturedSessions.noting({
        sessions: A.filter(plan.sessions, (one) => !isHeld(one)),
        heldBack: A.filter(plan.sessions, isHeld),
        // A daily run that left threads for the next one is not done, and neither is one that could not look at every
        // place, so the next one is daily too.
        dailyAt: plan.isDaily && plan.later === 0 && plan.isLookedAt ? O.some(now) : captured.dailyAt
      }),
      CapturedSessions.FromJson.encodeEffect
    )
    yield* savePrivateFile({ file: capturedFile, text })
    yield* save
  }).pipe(Effect.scoped, Effect.mapError(stopped))

  return {
    read,
    plan,
    isWithoutNotes: O.isNone(noted),
    isLearningAnew,
    reader: claude.reader,
    note
  }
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
export const leftLines = ({
  plan,
  read,
  isWithoutNotes,
  isLearningAnew
}: Pick<OwnCapture, "plan" | "read" | "isWithoutNotes" | "isLearningAnew">): ReadonlyArray<string> => {
  const unread = O.match(read.others, { onNone: () => 0, onSome: ({ places }) => places.length })
  const gone = A.countBy(read.threads, ({ placement: { rule } }) => rule === PlacementRule.Enum.FolderGone)
  const nobodys = A.dedupe(A.flatMap(read.heldAsNobodys, ({ folders }) => folders)).length
  const anothers = A.dedupe(A.flatMap(read.heldAsAnothers, ({ folders }) => folders)).length
  const younger = A.dedupe(A.flatMap(read.older.sessions, ({ folders }) => folders)).length
  const left = A.flatMap(
    [
      [plan.later, `Threads of yours that wait for the next run, as this one was full: ${plan.later}.`],
      [plan.held, `Sessions of yours that were held back before and did not change since: ${plan.held}.`],
      [plan.active, `Threads of yours that are still active, taken once quiet or a day has passed: ${plan.active}.`],
      [plan.refused, `Sessions of yours that were erased from the store, so left out: ${plan.refused}.`],
      [
        plan.unplaced,
        `Sessions captured before that wait because nobody knows which repository they went under: ${plan.unplaced}. An earlier learnt.json or the manifest of the run that took them says it: put the run's folder back under sent/. Where both are lost they stay on this machine, and what was captured of them stays in the store.`
      ],
      [plan.unlisted, `Sessions of yours that wait because their files could not be listed: ${plan.unlisted}.`],
      [
        plan.elsewhere,
        `Sessions captured before that are not taken any more, as they are held back or not known to be yours: ${plan.elsewhere}.`
      ],
      [
        gone,
        `Threads to sort because a folder they used is gone and nobody is listed for it: ${gone}. "agents owners" says where those folders stood.`
      ],
      [
        read.heldAsNobodys.length,
        `Sessions held only because an earlier run found nobody's folder where they ran, though it would be yours today: ${read.heldAsNobodys.length}, in ${nobodys} folders. "agents owners" names those folders. A session goes once a new line in the list of owners names each of them it ran in.`
      ],
      [
        read.heldAsAnothers.length,
        `Sessions held because an earlier list gave a folder they used to another owner, though no line does today: ${read.heldAsAnothers.length}, in ${anothers} folders. "agents owners" names those folders and says what to do if that line was a mistake.`
      ],
      [
        read.older.sessions.length,
        `Sessions of yours that are older than the repository that stands now where they worked: ${read.older.sessions.length}, in ${younger} repositories. Nobody knows what stood there before. "agents owners" names the repositories.`
      ],
      [
        read.older.untold.length,
        `Repositories whose age the disk does not tell, so no session was compared with them: ${read.older.untold.length}.`
      ],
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
  const isIndexRead = O.match(read.others, { onNone: () => true, onSome: (rest) => rest.isIndexRead })
  const first = A.flatMap(
    [
      [isWithoutNotes, "The notes of earlier runs in captured.json were damaged, so every thread was looked at again."],
      [
        isLearningAnew,
        "Threads were captured before and learnt.json was not there, so what is known of their owners was learnt anew, as you asked. What it said of folders and sessions that are gone is lost."
      ],
      [
        !isIndexRead,
        "The index of this machine's files gave no answer, so nobody knows where else your sessions stand and none is taken."
      ]
    ] as const,
    ([is, line]) => (is ? [line] : [])
  )
  return A.flatten([first, left, unlisted, unnamed])
}
