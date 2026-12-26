/**
 * Read and keep the file of what this machine learnt about whose its threads are.
 *
 * **Details**
 *
 * The one thing not to break: a damaged file stops the run. Counted as empty, it would lose the signs of every client
 * whose folder is gone, and their threads would become the person's.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { Learnt } from "./Learnt.schema.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"

const fileIn = Effect.fnUntraced(function* (data: string): Effect.fn.Return<string, never, Path.Path> {
  const path = yield* Path.Path
  return path.join(data, "learnt.json")
})

/**
 * What earlier runs learnt, by the folder the ledger is kept in, or nothing where none kept it.
 *
 * @category programs
 */
export const readLearnt = Effect.fn("agents.readLearnt")(function* (
  data: string
): Effect.fn.Return<O.Option<Learnt>, ViewStopped, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const file = yield* fileIn(data)
  const read = fs
    .exists(file)
    .pipe(
      Effect.flatMap((isThere) =>
        isThere
          ? fs.readFileString(file).pipe(Effect.flatMap(Learnt.FromJson.decodeEffect), Effect.asSome)
          : Effect.succeedNone
      )
    )
  return yield* read.pipe(
    Effect.mapError(({ message }) =>
      ViewStopped.make({
        reason: `What earlier runs learnt about the owners of threads could not be read, so none is judged. Put back a good copy of ${file}: ${message}`
      })
    )
  )
})

/**
 * Keep what is known now for the next run.
 *
 * @category programs
 */
export const saveLearnt = Effect.fn("agents.saveLearnt")(function* (input: {
  readonly data: string
  readonly learnt: Learnt
}): Effect.fn.Return<void, S.SchemaError | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const file = yield* fileIn(input.data)
  const text = yield* Learnt.FromJson.encodeEffect(Learnt.inOrder(input.learnt))
  yield* savePrivateFile({ file, text }).pipe(Effect.scoped)
})
