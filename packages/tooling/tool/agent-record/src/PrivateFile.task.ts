/**
 * Write a file that only this user may read, whole or not at all.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"

/**
 * Write a private file through a temporary one, so that a reader finds the old text or the new one and never a part.
 *
 * **Details**
 *
 * The temporary file lies beside the target. Give `staging` where the target's own folder must hold nothing else. It
 * must lie on the same file system, because the last step is a rename.
 *
 * @category programs
 */
export const savePrivateFile = Effect.fn("agents.savePrivateFile")(function* (input: {
  readonly file: string
  readonly text: string
  readonly staging?: string
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = input.staging ?? path.dirname(input.file)
  yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 })
  const temp = yield* fs.makeTempFileScoped({ directory })
  yield* fs.chmod(temp, 0o600)
  yield* fs.writeFileString(temp, input.text)
  yield* fs.rename(temp, input.file)
}, Effect.scoped)
