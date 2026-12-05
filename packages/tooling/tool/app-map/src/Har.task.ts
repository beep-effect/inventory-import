/**
 * The recording phase of a guarded session. The session owner enters this scope after the sign-in check.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Stream from "effect/Stream"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"
import type { BrowserContext } from "playwright-core"

import { harUrlFilter } from "./Har.rules.ts"
import { makeRawFolder } from "./RawFolder.task.ts"
import type { Target } from "./Target.schema.ts"
import { CaptureManifest } from "./Target.schema.ts"

/**
 * Start a filtered recording in the run's private artifact directory. A failed flush fails the run.
 *
 * @category programs
 */
export const recordHar = Effect.fn("Map.recordHar")(function* <E, R>(input: {
  readonly context: BrowserContext
  readonly target: Target
  readonly targetDirectory: string
  readonly during: Effect.Effect<void, E, R>
}): Effect.fn.Return<CaptureManifest, E | string | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path | R> {
  const filter = harUrlFilter(input.target)
  if (O.isNone(filter))
    return yield* Effect.fail("Choose capture.recordHosts from the target's allowed hosts and allow a recording route.")
  const paths = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const runFolder = yield* makeRawFolder({ raw: input.target.folders.raw, targetDirectory: input.targetDirectory })
  const pending = paths.join(runFolder, "incomplete.har")
  const file = paths.join(runFolder, "requests.har")
  yield* Effect.acquireUseRelease(
    Effect.tryPromise({
      try: () =>
        input.context.tracing.startHar(pending, { content: "embed", mode: "minimal", urlFilter: filter.value }),
      catch: () => "Could not start the filtered HAR recording."
    }),
    () => input.during,
    () =>
      Effect.tryPromise({
        try: () => input.context.tracing.stopHar(),
        catch: () => "The browser could not finish the HAR. Any partial recording remains in the raw run folder."
      })
  )
  const hash = sha256.create()
  yield* fs.stream(pending).pipe(
    Stream.runForEach((bytes) =>
      Effect.sync(() => {
        hash.update(bytes)
      })
    )
  )
  const manifest = CaptureManifest.make({
    target: input.target.id,
    files: [{ path: file, sha256: bytesToHex(hash.digest()) }]
  })
  yield* fs.rename(pending, file)
  return manifest
})
