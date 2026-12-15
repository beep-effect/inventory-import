/**
 * A real exiftool writes the beep QA provenance into a real PNG and GIF and reads it back, and refuses a video
 * container; every case skips when no exiftool executable is installed.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it } from "@effect/vitest"
import { assertInclude, assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Base64 from "effect/encoding/Base64"

import type { TestContext } from "vitest"

import { Exiftool } from "@beep/exiftool/Exiftool"
import { provenanceFromRawTags } from "@beep/exiftool/ExiftoolConfig"
import { ExiftoolError } from "@beep/exiftool/ExiftoolError"
import type { ReadTagsResult, WriteTagsResult } from "@beep/exiftool/ExiftoolModels"
import { BeepQaProvenance, ReadTagsRequest, WriteXmpPacketRequest } from "@beep/exiftool/ExiftoolModels"

const SKIP_MESSAGE = "The exiftool executable was not found."

const RED_8X8_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAEklEQVR4nGP8y4AdsOAQH6QSANErARssm0F5AAAAAElFTkSuQmCC"
const RED_8X8_GIF_BASE64 =
  "R0lGODlhCAAIAPcfMQAAACQAAEgAAGwAAJAAALQAANgAAPwAAAAkACQkAEgkAGwkAJAkALQkANgkAPwkAABIACRIAEhIAGxIAJBIALRIANhIAPxIAABsACRsAEhsAGxsAJBsALRsANhsAPxsAACQACSQAEiQAGyQAJCQALSQANiQAPyQAAC0ACS0AEi0AGy0AJC0ALS0ANi0APy0AADYACTYAEjYAGzYAJDYALTYANjYAPzYAAD8ACT8AEj8AGz8AJD8ALT8ANj8APz8AAAAVSQAVUgAVWwAVZAAVbQAVdgAVfwAVQAkVSQkVUgkVWwkVZAkVbQkVdgkVfwkVQBIVSRIVUhIVWxIVZBIVbRIVdhIVfxIVQBsVSRsVUhsVWxsVZBsVbRsVdhsVfxsVQCQVSSQVUiQVWyQVZCQVbSQVdiQVfyQVQC0VSS0VUi0VWy0VZC0VbS0Vdi0Vfy0VQDYVSTYVUjYVWzYVZDYVbTYVdjYVfzYVQD8VST8VUj8VWz8VZD8VbT8Vdj8Vfz8VQAAqiQAqkgAqmwAqpAAqrQAqtgAqvwAqgAkqiQkqkgkqmwkqpAkqrQkqtgkqvwkqgBIqiRIqkhIqmxIqpBIqrRIqthIqvxIqgBsqiRsqkhsqmxsqpBsqrRsqthsqvxsqgCQqiSQqkiQqmyQqpCQqrSQqtiQqvyQqgC0qiS0qki0qmy0qpC0qrS0qti0qvy0qgDYqiTYqkjYqmzYqpDYqrTYqtjYqvzYqgD8qiT8qkj8qmz8qpD8qrT8qtj8qvz8qgAA/yQA/0gA/2wA/5AA/7QA/9gA//wA/wAk/yQk/0gk/2wk/5Ak/7Qk/9gk//wk/wBI/yRI/0hI/2xI/5BI/7RI/9hI//xI/wBs/yRs/0hs/2xs/5Bs/7Rs/9hs//xs/wCQ/ySQ/0iQ/2yQ/5CQ/7SQ/9iQ//yQ/wC0/yS0/0i0/2y0/5C0/7S0/9i0//y0/wDY/yTY/0jY/2zY/5DY/7TY/9jY//zY/wD8/yT8/0j8/2z8/5D8/7T8/9j8//z8/yH/C05FVFNDQVBFMi4wAwEAAAAh+QQEZAAfACwAAAAACAAIAAAIFAAPCBxIsKDBgQYOKlzI8EBCgQEBADs="

/** The services every live case runs over: the Node platform and the service built on it. */
const LiveLayer = Exiftool.makeLayer().pipe(Layer.provideMerge(NodeServices.layer))

type LiveRequirements = Exiftool | FileSystem.FileSystem | Path.Path | Scope.Scope

type LiveFailure = ExiftoolError | PlatformError.PlatformError | S.SchemaError | WriteTagsResult

/** Whether a cause is the platform's report that the executable does not exist. */
const isNotFound = (cause: unknown): boolean =>
  PlatformError.isPlatformError(cause) &&
  Match.value(cause.reason).pipe(
    Match.tag("NotFound", () => true),
    Match.orElse(() => false)
  )

/** Whether an exiftool executable runs here; only its absence answers false, any other failure fails the case. */
const exiftoolAvailable = Effect.fnUntraced(function* (): Effect.fn.Return<boolean, ExiftoolError, Exiftool> {
  const exiftool = yield* Exiftool
  return yield* exiftool.version.pipe(
    Effect.as(true),
    Effect.catchIf(
      (error) => O.exists(error.cause, isNotFound),
      () => Effect.succeed(false)
    )
  )
})

/** Runs a live case when exiftool is installed, and skips it otherwise. */
const whenInstalled = Effect.fnUntraced(function* (live: {
  readonly context: TestContext
  readonly body: Effect.Effect<void, LiveFailure, LiveRequirements>
}): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
  const available = yield* exiftoolAvailable()
  yield* available ? live.body : Effect.sync(() => live.context.skip(SKIP_MESSAGE))
})

const provenanceFor = (sessionId: string): BeepQaProvenance =>
  BeepQaProvenance.make({
    actionId: "act-9",
    capturedAtEpochMs: 1753900000000,
    clockOffsetMs: O.some(12.5),
    commitSha: O.some("abc1234"),
    scenarioName: "sash-drag",
    sessionId,
    sourceVideo: O.some("video/capture.webm"),
    toolVersions: O.some({ exiftool: "13.55" })
  })

/** Writes the provenance into a real image, reads it back and checks every field survived. */
const roundTrip = Effect.fn("ExiftoolLive.roundTrip")(function* (image: {
  readonly fileName: string
  readonly base64: string
  readonly sessionId: string
}): Effect.fn.Return<ReadTagsResult, LiveFailure, LiveRequirements> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const exiftool = yield* Exiftool
  const tmpDir = yield* fs.makeTempDirectoryScoped({ prefix: "beep-exiftool-live-" })
  const filePath = path.join(tmpDir, image.fileName)
  const bytes = yield* Base64.decode(image.base64).pipe(Effect.fromResult, Effect.orDie)
  yield* fs.writeFile(filePath, bytes)

  const provenance = provenanceFor(image.sessionId)
  const written = yield* exiftool.writeXmpPacket(WriteXmpPacketRequest.make({ filePath, provenance }))
  strictEqual(written.tagsWritten, 8)

  const read = yield* exiftool.readTags(ReadTagsRequest.make({ filePath }))
  strictEqual(read.metadata.raw["XMP-beepQA:SessionId"], image.sessionId)

  const decoded = provenanceFromRawTags(read.metadata.raw)
  const decodedEncoded = yield* Effect.transposeOption(decoded.pipe(O.map(BeepQaProvenance.encodeEffect)))
  const provenanceEncoded = yield* BeepQaProvenance.encodeEffect(provenance)
  assertSome(decodedEncoded, provenanceEncoded)

  return read
})

describe("@beep/exiftool live", () => {
  it.layer(LiveLayer, { excludeTestServices: true, timeout: "30 seconds" })("with a real exiftool", (it) => {
    it.effect(
      "round-trips XMP-beepQA provenance through a real PNG",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
        yield* whenInstalled({
          context,
          body: Effect.gen(function* () {
            const read = yield* roundTrip({
              fileName: "frame.png",
              base64: RED_8X8_PNG_BASE64,
              sessionId: "sess-live-png"
            })
            assertSome(read.metadata.fileType, "PNG")
            assertSome(read.metadata.imageWidth, 8)
          })
        })
      })
    )

    it.effect(
      "round-trips XMP-beepQA provenance through a real GIF",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
        yield* whenInstalled({
          context,
          body: Effect.gen(function* () {
            const read = yield* roundTrip({
              fileName: "frame.gif",
              base64: RED_8X8_GIF_BASE64,
              sessionId: "sess-live-gif"
            })
            assertSome(read.metadata.fileType, "GIF")
          })
        })
      })
    )

    it.effect(
      "refuses video containers with a pointer at FFmpeg.writeContainerMetadata",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
        yield* whenInstalled({
          context,
          body: Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem
            const path = yield* Path.Path
            const exiftool = yield* Exiftool
            const tmpDir = yield* fs.makeTempDirectoryScoped({ prefix: "beep-exiftool-live-" })
            const filePath = path.join(tmpDir, "capture.webm")
            yield* fs.writeFileString(filePath, "not really webm")

            const error = yield* Effect.flip(
              exiftool.writeXmpPacket(WriteXmpPacketRequest.make({ filePath, provenance: provenanceFor("sess-live") }))
            )

            assertTrue(ExiftoolError.is(error))
            assertInclude(error.message, "FFmpeg.writeContainerMetadata")
          })
        })
      })
    )
  })
})
