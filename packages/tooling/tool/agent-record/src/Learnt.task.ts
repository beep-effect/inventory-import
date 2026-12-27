/**
 * Read and keep the file of what this machine learnt about whose its threads are.
 *
 * **Details**
 *
 * The one thing not to break: a damaged file stops the run, and so does one that another run changed in the meantime.
 * Counted as empty or written over, it would lose the signs of every client whose folder is gone, and their threads would
 * become the person's.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Random from "effect/Random"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { Learnt } from "./Learnt.schema.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"

/**
 * What earlier runs learnt, with the text it stood in
 *
 * @category models
 */
export interface KeptLearnt {
  readonly learnt: Learnt
  /** The file's text, by which a save tells whether another run changed it since. */
  readonly text: string
}

/**
 * Where what was learnt is kept, by the folder the ledger is kept in.
 *
 * @category getters
 */
export const learntFiles = Effect.fnUntraced(function* (
  data: string
): Effect.fn.Return<{ readonly file: string; readonly previous: string; readonly running: string }, never, Path.Path> {
  const path = yield* Path.Path
  return {
    file: path.join(data, "learnt.json"),
    /** The version before the last one that changed something. */
    previous: path.join(data, "learnt.previous.json"),
    /** It stands there while a run works. */
    running: path.join(data, "learnt.running")
  }
})

const textOf = Effect.fnUntraced(function* (
  file: string
): Effect.fn.Return<O.Option<string>, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs.readFileString(file).pipe(
    Effect.asSome,
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone)
  )
})

/**
 * What a person can do where the file is missing or cannot be read, as a sentence. The version before it is only named
 * where there is one: the first save leaves none.
 *
 * @category getters
 */
export const learntRemedy = Effect.fnUntraced(function* (
  data: string
): Effect.fn.Return<string, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const { file, previous } = yield* learntFiles(data)
  const isKept = yield* fs.exists(previous).pipe(Effect.orElseSucceed(() => false))
  const copy = isKept ? `${previous}, the version before it` : "a copy of your own"
  return `Put a good copy back as ${file}, such as ${copy}. Where there is none, move away ${isKept ? "both files" : "what stands there"} and run "agents capture --learn-anew" once: what it said of folders and sessions that are gone is then lost.`
})

/**
 * What earlier runs learnt, by the folder the ledger is kept in, or nothing where none kept it.
 *
 * **Details**
 *
 * Where only the version before it is there, it was kept once and is lost, so the run stops.
 *
 * @category programs
 */
export const readLearnt = Effect.fn("agents.readLearnt")(function* (
  data: string
): Effect.fn.Return<O.Option<KeptLearnt>, ViewStopped, FileSystem.FileSystem | Path.Path> {
  const { file, previous } = yield* learntFiles(data)
  const read = Effect.gen(function* () {
    const text = yield* textOf(file)
    if (O.isNone(text)) {
      const before = yield* textOf(previous)
      if (O.isNone(before)) return O.none()
      return yield* ViewStopped.make({ reason: `${file} is not there, though ${previous} is.` })
    }
    const learnt = yield* Learnt.FromJson.decodeEffect(text.value)
    return O.some({ learnt, text: text.value })
  })
  return yield* read.pipe(
    Effect.catch(({ message }) =>
      Effect.flatMap(learntRemedy(data), (remedy) =>
        Effect.fail(
          ViewStopped.make({
            reason: `What earlier runs learnt about the owners of threads could not be read, so none is judged. ${remedy} ${message}`
          })
        )
      )
    )
  )
})

/**
 * A check that a run is still the only one, which stops it where it is not
 *
 * @category models
 */
export type StillHeld = Effect.Effect<void, ViewStopped>

/** How often a run shows that it still works, and how long its mark counts after it last did. */
const beat = Duration.minutes(1)
const longestSilence = Duration.minutes(10)

/**
 * Let only one run go on, for as long as the scope is open, or stop where another one works.
 *
 * **Details**
 *
 * The run leaves a mark in the capture folder and renews it every minute. One that was not renewed for ten minutes was left
 * behind by a run that was cut short, and so was one whose time is more than ten minutes ahead. A machine that slept
 * leaves such a mark too, and its run wakes up beside another. So it gives back a check that the mark is still its own.
 *
 * **Gotchas**
 *
 * Hold it from before the first file is read until all is noted. Two runs that both take the same thread would store it
 * twice, also where neither learns anything new. Run the check before each thing that is kept.
 *
 * @category programs
 */
export const holdRun = Effect.fn("agents.holdRun")(function* (
  data: string
): Effect.fn.Return<{ readonly stillHeld: StillHeld }, ViewStopped, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const { running } = yield* learntFiles(data)
  const failed = ({ message }: PlatformError.PlatformError) =>
    ViewStopped.make({ reason: `The mark of a run could not be written in the capture folder: ${message}` })
  const [one, other] = [yield* Random.nextInt, yield* Random.nextInt]
  const own = `${one} ${other}`
  const isOwn = textOf(running).pipe(Effect.map(O.contains(own)), Effect.provideService(FileSystem.FileSystem, fs))
  const renew = Effect.flatMap(DateTime.now, (now) =>
    fs.utimes(running, DateTime.toDateUtc(now), DateTime.toDateUtc(now))
  )
  const now = yield* DateTime.now
  const left = yield* fs.stat(running).pipe(Effect.option)
  const isLeftBehind = left.pipe(
    O.flatMap(({ mtime }) => mtime),
    O.exists((at) => Math.abs(DateTime.toEpochMillis(now) - at.getTime()) > Duration.toMillis(longestSilence))
  )
  yield* fs.makeDirectory(data, { recursive: true, mode: 0o700 }).pipe(Effect.mapError(failed))
  if (isLeftBehind) yield* fs.remove(running, { force: true }).pipe(Effect.mapError(failed))
  yield* Effect.acquireRelease(
    fs.writeFileString(running, own, { flag: "wx", mode: 0o600 }).pipe(
      Effect.andThen(renew),
      Effect.catchReason("PlatformError", "AlreadyExists", () =>
        Effect.fail(
          ViewStopped.make({
            reason: `Another run captures threads on this machine, so this one stops. Run it again once that one is done. If none is running, ${running} was left behind, and it stops counting ten minutes after its time.`
          })
        )
      ),
      Effect.catchTag("PlatformError", (error) => failed(error).pipe(Effect.fail))
    ),
    () =>
      fs.remove(running, { force: true }).pipe(
        Effect.when(isOwn),
        Effect.ignore({
          log: "Warn",
          message: "The mark of this run could not be removed. It stops counting in ten minutes."
        })
      )
  )
  yield* renew.pipe(
    Effect.when(isOwn),
    Effect.ignore({
      log: "Warn",
      message: "The mark of this run could not be renewed. Another run may start beside it."
    }),
    Effect.delay(beat),
    Effect.forever,
    Effect.forkScoped
  )
  const stillHeld: StillHeld = isOwn.pipe(
    Effect.mapError(failed),
    Effect.filterOrFail(
      (is) => is,
      () =>
        ViewStopped.make({
          reason:
            "This run showed no sign of itself for ten minutes, as when a machine sleeps, and another one began. So this one stops and keeps nothing. Run it again once that one is done."
        })
    ),
    Effect.andThen(renew.pipe(Effect.mapError(failed)))
  )
  return { stillHeld }
})

/**
 * Keep what is known now for the next run, and the version before it beside it.
 *
 * **Gotchas**
 *
 * It stops where the file is not as this run read it. What another run learnt since is not in what this one judged by.
 * Two that save at the same moment are kept apart by {@link holdRun} alone.
 *
 * @category programs
 */
export const saveLearnt = Effect.fn("agents.saveLearnt")(function* (input: {
  readonly data: string
  readonly learnt: Learnt
  /** What this run read, or nothing where nothing was kept. */
  readonly before: O.Option<Pick<KeptLearnt, "text">>
}): Effect.fn.Return<
  void,
  ViewStopped | S.SchemaError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const { file, previous } = yield* learntFiles(input.data)
  const text = yield* Learnt.FromJson.encodeEffect(Learnt.inOrder(input.learnt))
  const before = O.map(input.before, (one) => one.text)
  const isAsRead = O.makeEquivalence<string>((one, other) => one === other)
  yield* fs.makeDirectory(input.data, { recursive: true, mode: 0o700 })
  const now = yield* textOf(file)
  if (!isAsRead(now, before))
    return yield* ViewStopped.make({
      reason: `Another run changed ${file} while this one read the threads, so this one stops. Run it again.`
    })
  if (O.contains(before, text)) return
  if (O.isSome(before)) yield* savePrivateFile({ file: previous, text: before.value, durable: true })
  yield* savePrivateFile({ file, text, durable: true })
})
