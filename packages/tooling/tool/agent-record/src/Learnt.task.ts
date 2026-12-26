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
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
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
): Effect.fn.Return<{ readonly file: string; readonly previous: string; readonly saving: string }, never, Path.Path> {
  const path = yield* Path.Path
  return {
    file: path.join(data, "learnt.json"),
    /** The version before the last one that changed something. */
    previous: path.join(data, "learnt.previous.json"),
    /** It stands there while a run writes. */
    saving: path.join(data, "learnt.saving")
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
 * What earlier runs learnt, by the folder the ledger is kept in, or nothing where none kept it.
 *
 * @category programs
 */
export const readLearnt = Effect.fn("agents.readLearnt")(function* (
  data: string
): Effect.fn.Return<O.Option<KeptLearnt>, ViewStopped, FileSystem.FileSystem | Path.Path> {
  const { file, previous } = yield* learntFiles(data)
  const read = Effect.gen(function* () {
    const text = yield* textOf(file)
    if (O.isNone(text)) return O.none()
    const learnt = yield* Learnt.FromJson.decodeEffect(text.value)
    return O.some({ learnt, text: text.value })
  })
  return yield* read.pipe(
    Effect.mapError(({ message }) =>
      ViewStopped.make({
        reason: `What earlier runs learnt about the owners of threads could not be read, so none is judged. Put back a good copy of ${file}, such as ${previous}, which holds the version before it: ${message}`
      })
    )
  )
})

/** How long a mark of a save counts. A run that was stopped in the middle of one leaves it behind. */
const longestSaveMillis = 60 * 60 * 1000

/** Mark that this run writes, for as long as the scope is open, or stop where another one does. */
const holdSave = Effect.fnUntraced(function* (
  saving: string
): Effect.fn.Return<void, ViewStopped | PlatformError.PlatformError, FileSystem.FileSystem | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const now = yield* DateTime.now
  const left = yield* fs.stat(saving).pipe(Effect.option)
  const isOld = left.pipe(
    O.flatMap(({ mtime }) => mtime),
    O.exists((at) => DateTime.toEpochMillis(now) - at.getTime() > longestSaveMillis)
  )
  if (isOld) yield* fs.remove(saving, { force: true })
  yield* Effect.acquireRelease(
    fs.writeFileString(saving, "", { flag: "wx", mode: 0o600 }).pipe(
      Effect.catchReason("PlatformError", "AlreadyExists", () =>
        Effect.fail(
          ViewStopped.make({
            reason: `Another run is writing what it learnt about the owners of threads, so this one stops. Run it again once that one is done. If none is running, ${saving} was left behind and counts for an hour.`
          })
        )
      )
    ),
    () =>
      fs.remove(saving, { force: true }).pipe(
        Effect.ignore({
          log: "Warn",
          message: "The mark of a run that saves could not be removed. It counts for an hour."
        })
      )
  )
})

/**
 * Keep what is known now for the next run, and the version before it beside it.
 *
 * **Gotchas**
 *
 * It stops where the file is not as this run read it. What another run learnt since is not in what this one judged by.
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
  const { file, previous, saving } = yield* learntFiles(input.data)
  const text = yield* Learnt.FromJson.encodeEffect(Learnt.inOrder(input.learnt))
  const before = O.map(input.before, (one) => one.text)
  const isAsRead = O.makeEquivalence<string>((one, other) => one === other)
  yield* Effect.gen(function* () {
    yield* fs.makeDirectory(input.data, { recursive: true, mode: 0o700 })
    yield* holdSave(saving)
    const now = yield* textOf(file)
    if (!isAsRead(now, before))
      return yield* ViewStopped.make({
        reason: `Another run changed ${file} while this one read the threads, so this one stops. Run it again.`
      })
    if (O.contains(before, text)) return
    if (O.isSome(before)) yield* savePrivateFile({ file: previous, text: before.value, durable: true })
    yield* savePrivateFile({ file, text, durable: true })
  }).pipe(Effect.scoped)
})
