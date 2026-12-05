/**
 * The recording phase of a guarded session. The session owner enters this scope after the sign-in check.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { BrowserContext, Tracing } from "playwright-core"

import { finishArtifact } from "./Artifact.task.ts"
import { harUrlFilter } from "./Har.rules.ts"
import { makeRawFolder } from "./RawFolder.task.ts"
import type { AttachStreamTarget } from "./Streams.task.ts"
import { writeStreams } from "./Streams.task.ts"
import type { Target } from "./Target.schema.ts"
import { CaptureManifest } from "./Target.schema.ts"
import { withWorkerGuard } from "./WorkerGuard.task.ts"

const archive = S.fromJsonString(
  S.Struct({ log: S.StructWithRest(S.Struct({ entries: S.Array(S.JsonObject) }), [S.Record(S.String, S.Json)]) })
)

const readArchive = (file: string) =>
  FileSystem.FileSystem.pipe(
    Effect.flatMap((fs) => fs.readFileString(file)),
    Effect.flatMap((text) =>
      S.decodeEffect(archive)(text).pipe(Effect.mapError(() => "Could not decode an incomplete network archive."))
    )
  )

// A release cannot be interrupted, so a flush the browser never finishes is bounded here, not by the caller's timeout.
const withArchive = <A, E, R>(
  tracing: Tracing,
  path: string,
  urlFilter: RegExp,
  during: Effect.Effect<A, E, R>,
  archive: string
) =>
  Effect.acquireUseRelease(
    Effect.tryPromise({
      try: () => tracing.startHar(path, { content: "embed", mode: "minimal", urlFilter }),
      catch: () => "Could not start the filtered HAR recording."
    }),
    () => during,
    () =>
      Effect.tryPromise({
        try: () => tracing.stopHar(),
        catch: () => "The browser could not finish the HAR. Any partial recording remains in the raw run folder."
      }).pipe(
        Effect.interruptible,
        Effect.timeoutOrElse({
          duration: "20 seconds",
          orElse: () =>
            Effect.fail(
              "The " +
                archive +
                " HAR did not finish within 20 seconds. Any partial recording remains in the raw run folder."
            )
        })
      )
  )

/**
 * Start a filtered recording in the run's private artifact directory. A failed flush fails the run.
 *
 * @category programs
 */
const capture = Effect.fn("Map.captureArtifacts")(function* <E, R>(input: {
  readonly context: BrowserContext
  readonly target: Target
  readonly targetDirectory: string
  readonly during: (pendingStreams: string) => Effect.Effect<boolean, E, R>
}): Effect.fn.Return<CaptureManifest, E | string | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path | R> {
  const filter = harUrlFilter(input.target)
  if (O.isNone(filter))
    return yield* Effect.fail("Choose capture.recordHosts from the target's allowed hosts and allow a recording route.")
  const paths = yield* Path.Path
  const runFolder = yield* makeRawFolder({ raw: input.target.folders.raw, targetDirectory: input.targetDirectory })
  const pending = paths.join(runFolder, "incomplete.har")
  const file = paths.join(runFolder, "requests.har")
  const pendingStreams = paths.join(runFolder, "incomplete.jsonl")
  const outbound = paths.join(runFolder, "incomplete-outbound.har")
  const streams = yield* withWorkerGuard(input.context, (observe) =>
    withArchive(
      input.context.tracing,
      pending,
      filter.value,
      withArchive(
        input.context.request.tracing,
        outbound,
        filter.value,
        observe(input.during(pendingStreams)),
        "transport"
      ),
      "browser"
    )
  )
  const fs = yield* FileSystem.FileSystem
  const transport = yield* readArchive(outbound)
  const browser = yield* readArchive(pending)
  // A locally fulfilled route is the browser-facing reply. The API context observed the actual transmission.
  const entries = [
    ...A.filter(browser.log.entries, (entry) => entry._wasFulfilled !== true),
    ...transport.log.entries
  ].sort((left, right) => Str.localeCompare(String(left.startedDateTime), String(right.startedDateTime)))
  const joined = paths.join(runFolder, "incomplete-network.har")
  const encodedHar = yield* S.encodeEffect(S.fromJsonString(S.JsonObject))({
    log: { ...browser.log, entries }
  }).pipe(Effect.mapError(() => "Could not encode the network archive."))
  yield* fs.writeFileString(joined, encodedHar, { flag: "wx", mode: 0o600 })
  yield* fs.remove(outbound)
  yield* fs.remove(pending)
  const har = yield* finishArtifact({ pending: joined, file, target: input.target.id })
  if (!streams) return har
  const streamFile = yield* finishArtifact({
    pending: pendingStreams,
    file: paths.join(runFolder, "streams.jsonl"),
    target: input.target.id
  })
  const manifest = CaptureManifest.make({ target: input.target.id, files: [...har.files, ...streamFile.files] })
  const encoded = yield* S.encodeEffect(S.fromJsonString(CaptureManifest))(manifest).pipe(
    Effect.mapError(() => "Could not encode the capture manifest.")
  )
  const temporary = paths.join(runFolder, "incomplete.manifest")
  yield* fs.writeFileString(temporary, encoded, { flag: "wx", mode: 0o600 })
  yield* fs.rename(temporary, paths.join(runFolder, "manifest.json"))
  return manifest
})

interface Recording {
  readonly context: BrowserContext
  readonly target: Target
  readonly targetDirectory: string
}

/** Record an HTTP archive after the sign-in handoff.
 * @category programs
 */
export const recordHar = <E, R>(input: Recording & { readonly during: Effect.Effect<void, E, R> }) =>
  capture({ ...input, during: () => input.during.pipe(Effect.as(false)) })

/** Record the HTTP archive and stream JSONL over one observation and publish their checked paths together.
 * @category programs
 */
export const recordNetwork = <E, R>(
  input: Recording & { readonly during: (attach: AttachStreamTarget) => Effect.Effect<void, E, R> }
) => capture({ ...input, during: (pending) => writeStreams({ ...input, pending }).pipe(Effect.as(true)) })
