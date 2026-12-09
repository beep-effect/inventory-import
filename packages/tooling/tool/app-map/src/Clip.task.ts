/**
 * Cut one stretch of a raw video to a GIF beside it, both inside the target's raw folder, and name the GIF by its path
 * and hash. A clip is never written over a file already there.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"

import { clipName, gifArguments } from "./Clip.rules.ts"
import type { ClipRequest } from "./Clip.schema.ts"
import { ClipError } from "./Clip.schema.ts"
import { Ffmpeg } from "./Ffmpeg.service.ts"
import { outsideGit, rawRoot } from "./RawFolder.task.ts"
import type { Target } from "./Target.schema.ts"
import { CaptureManifest } from "./Target.schema.ts"

/**
 * Cut a clip to a GIF and return its path and hash
 *
 * **Details**
 *
 * The video must sit inside the target's raw folder, and its real folder outside every repository, even when the raw
 * folder's path is a link into one; the GIF is written beside it, named by `clipName`, and read back for its SHA-256.
 *
 * @category programs
 */
export const cutClip = Effect.fn("Map.cutClip")(function* (input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly request: ClipRequest
}): Effect.fn.Return<CaptureManifest, ClipError, Ffmpeg | FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const outside = () => ClipError.make({ message: "The video must be inside the target's raw folder" })
  const root = yield* rawRoot({ raw: input.target.folders.raw, targetDirectory: input.targetDirectory }).pipe(
    Effect.flatMap((configured) => fs.realPath(configured)),
    Effect.mapError(() => ClipError.make({ message: "The target's raw folder could not be found" }))
  )
  const video = yield* fs
    .realPath(paths.resolve(input.request.video))
    .pipe(Effect.mapError(() => ClipError.make({ message: "The video could not be found" })))
  if (!Str.startsWith(root + paths.sep)(video)) return yield* outside()
  // The raw folder's own path may be a link into a repository: its real place is checked as well.
  yield* outsideGit(paths.dirname(video)).pipe(
    Effect.mapError(() => ClipError.make({ message: "The video must be outside every Git repository" }))
  )
  const output = paths.join(paths.dirname(video), clipName(input.request))
  const ffmpeg = yield* Ffmpeg
  yield* ffmpeg.run(gifArguments({ request: Struct.assign(input.request, { video }), output }))
  const bytes = yield* fs
    .readFile(output)
    .pipe(Effect.mapError(() => ClipError.make({ message: "ffmpeg wrote no clip" })))
  return CaptureManifest.make({ target: input.target.id, files: [{ path: output, sha256: bytesToHex(sha256(bytes)) }] })
})
