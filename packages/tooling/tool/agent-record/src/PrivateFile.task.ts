/**
 * Write a file that only this user may read, whole or not at all.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"

/**
 * Write a private file through a temporary one, so that a reader finds the old text or the new one and never a part.
 *
 * **Details**
 *
 * The temporary file lies beside the target. Give `staging` where the target's own folder must hold nothing else. It
 * must lie on the same file system, because the last step is a rename. With `durable` the file is on the disk before
 * this returns, for a note that what comes next relies on even after a power cut.
 *
 * @category programs
 */
export const savePrivateFile = Effect.fn("agents.savePrivateFile")(function* (input: {
  readonly file: string
  readonly text: string | Uint8Array
  readonly staging?: string
  readonly durable?: true
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = input.staging ?? path.dirname(input.file)
  yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 })
  const temp = yield* fs.makeTempFileScoped({ directory })
  yield* fs.chmod(temp, 0o600)
  yield* P.isString(input.text) ? fs.writeFileString(temp, input.text) : fs.writeFile(temp, input.text)
  const reach = (place: string) =>
    input.durable === true ? Effect.flatMap(fs.open(place, { flag: "r" }), (file) => file.sync) : Effect.void
  yield* reach(temp)
  yield* fs.rename(temp, input.file)
  yield* reach(path.dirname(input.file))
}, Effect.scoped)
