/**
 * The recording phase of a guarded session. The session owner enters this scope after the sign-in check.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import type { BrowserContext, Tracing } from "playwright-core"

import { finishArtifact } from "./Artifact.task.ts"
import { answeredByCapture } from "./CaptureHttp.task.ts"
import { harUrlFilter } from "./Har.rules.ts"
import { makeRawFolder } from "./RawFolder.task.ts"
import type { AttachStreamTarget } from "./Streams.task.ts"
import { writeStreams } from "./Streams.task.ts"
import type { Target } from "./Target.schema.ts"
import { CaptureManifest, NetworkArchive } from "./Target.schema.ts"
import { withWorkerGuard } from "./WorkerGuard.task.ts"

const readArchive = (file: string) =>
  FileSystem.FileSystem.pipe(
    Effect.flatMap((fs) => fs.readFileString(file)),
    Effect.flatMap((text) =>
      NetworkArchive.FromJson.decodeEffect(text).pipe(
        Effect.mapError(() => "Could not decode an incomplete network archive.")
      )
    )
  )

// Playwright writes a status of -1 until a reply arrives, and keeps it for a request that failed.
const unanswered = (entry: S.JsonObject): boolean => {
  const response = entry.response
  const status = P.isObject(response) ? Reflect.get(response, "status") : undefined
  return !P.isNumber(status) || status <= 0
}

/** An entry's start as the sort compares it: its ISO time as written, anything else written out. */
const startedText = (started: unknown): string => (P.isString(started) ? started : Formatter.format(started))

interface ArchiveRun<A, E, R> {
  readonly path: string
  readonly urlFilter: RegExp
  readonly during: Effect.Effect<A, E, R>
}

const withArchive: {
  <A, E, R>(run: ArchiveRun<A, E, R>): (tracing: Tracing) => Effect.Effect<A, E | string, R>
  <A, E, R>(tracing: Tracing, run: ArchiveRun<A, E, R>): Effect.Effect<A, E | string, R>
} = dual(2, <A, E, R>(tracing: Tracing, run: ArchiveRun<A, E, R>): Effect.Effect<A, E | string, R> => {
  const { path, urlFilter, during } = run
  return Effect.acquireUseRelease(
    Effect.tryPromise({
      try: () => tracing.startHar(path, { content: "embed", mode: "minimal", urlFilter }),
      catch: () => "Could not start the filtered HAR recording."
    }),
    () => during,
    () =>
      Effect.tryPromise({
        try: () => tracing.stopHar(),
        catch: () => "The browser could not finish the HAR. Any partial recording remains in the raw run folder."
      })
  )
})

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
  const streams = yield* withWorkerGuard({
    context: input.context,
    use: (observe) =>
      withArchive(input.context.tracing, {
        path: pending,
        urlFilter: filter.value,
        during: withArchive(input.context.request.tracing, {
          path: outbound,
          urlFilter: filter.value,
          during: observe(input.during(pendingStreams))
        })
      })
  })
  const fs = yield* FileSystem.FileSystem
  const transport = yield* readArchive(outbound)
  const browser = yield* readArchive(pending)
  // A reply given in the server's place is the browser-facing reply; the API context observed the actual
  // transmission. Under capture every reply is given so, and the browser's own entries kept are those it got none to.
  const given = answeredByCapture(input.context)
  const entries = A.sort(
    [
      ...A.filter(browser.log.entries, (entry) => (given ? unanswered(entry) : entry._wasFulfilled !== true)),
      ...transport.log.entries
    ],
    Order.make((left: S.JsonObject, right: S.JsonObject) =>
      Str.localeCompare(startedText(left.startedDateTime), startedText(right.startedDateTime))
    )
  )
  const joined = paths.join(runFolder, "incomplete-network.har")
  const encodedHar = yield* NetworkArchive.FromJson.encodeUnknownEffect({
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
  const encoded = yield* CaptureManifest.FromJson.encodeEffect(manifest).pipe(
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
