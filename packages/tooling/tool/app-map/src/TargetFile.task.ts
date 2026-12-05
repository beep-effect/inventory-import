/**
 * Read a target file and the folder its relative paths are resolved against.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"

import { Target } from "./Target.schema.ts"

/**
 * Decode the target at a path, with the directory that holds it.
 *
 * @category programs
 */
export const readTarget = Effect.fn("Map.readTarget")(function* (
  file: string
): Effect.fn.Return<
  { readonly target: Target; readonly targetDirectory: string },
  string | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const text = yield* fs.readFileString(file)
  const target = yield* S.decodeEffect(S.fromJsonString(Target))(text).pipe(
    Effect.mapError(() => "Invalid target file")
  )
  return { target, targetDirectory: paths.dirname(paths.resolve(file)) }
})
