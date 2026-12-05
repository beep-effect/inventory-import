/**
 * Publish a completed raw artifact after reading its bytes back for the evidence manifest.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import * as Stream from "effect/Stream"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"

import { CaptureManifest } from "./Target.schema.ts"

/** Hash a closed file, then give it the completed filename.
 * @category programs
 */
export const finishArtifact = Effect.fn("Map.finishArtifact")(function* (input: {
  readonly pending: string
  readonly file: string
  readonly target: string
}): Effect.fn.Return<CaptureManifest, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const hash = sha256.create()
  yield* fs.stream(input.pending).pipe(
    Stream.runForEach((bytes) =>
      Effect.sync(() => {
        hash.update(bytes)
      })
    )
  )
  const manifest = CaptureManifest.make({
    target: input.target,
    files: [{ path: input.file, sha256: bytesToHex(hash.digest()) }]
  })
  yield* fs.rename(input.pending, input.file)
  return manifest
})
