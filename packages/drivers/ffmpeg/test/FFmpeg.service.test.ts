/**
 * The FFmpeg service over scripted tools and the real file system: it probes, extracts frames into their final names
 * with a manifest and events, refuses to overwrite, turns a failed exit into an `FFmpegError`, and runs every capture
 * operation through a staged output, spawning only the runs each operation needs.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertInclude, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { FFmpeg } from "@beep/ffmpeg/FFmpeg"
import {
  ExtractClipRequest,
  ExtractFrameAtRequest,
  ExtractFramesAtManifest,
  ExtractFramesAtRequest,
  MetadataPair,
  ProbeRegionLuminanceRequest,
  RenderContactSheetRequest,
  RenderGifRequest,
  WriteContainerMetadataRequest
} from "@beep/ffmpeg/FFmpegCapture"
import { FFmpegError } from "@beep/ffmpeg/FFmpegError"
import type { FFmpegEvent } from "@beep/ffmpeg/FFmpegModels"
import { ExtractFramesManifest, ExtractFramesRequest, ProbeVideoRequest } from "@beep/ffmpeg/FFmpegModels"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { commandsAfter, fixtureOf, namesIn, seedVideo, spawnsAfter, stagedBytes } from "./support/fakeFfmpeg.ts"

/** An extract-frames manifest read from its JSON text. */
const ManifestText = S.fromJsonString(ExtractFramesManifest).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** An extract-frames-at manifest read from its JSON text. */
const AtManifestText = S.fromJsonString(ExtractFramesAtManifest).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** What a case may fail with. */
type CaseFailure = FFmpegError | PlatformError.PlatformError | S.SchemaError

/** What a case needs. */
type CaseNeeds = FFmpeg | FileSystem.FileSystem | Path.Path | Scope.Scope

/** Whether an ffmpeg run seeks before it opens its input, so the seek is a fast input seek. */
const seeksBeforeInput = (args: ReadonlyArray<string>): boolean =>
  O.all({
    seek: A.findFirstIndex(args, (arg) => arg === "-ss"),
    input: A.findFirstIndex(args, (arg) => arg === "-i")
  }).pipe(O.exists(({ input, seek }) => seek < input))

describe("@beep/ffmpeg service", () => {
  const probeFixture = fixtureOf(0)
  it.layer(probeFixture.layer, { timeout: "30 seconds" })("probes", (it) => {
    it.effect(
      "reads the probe ffprobe prints",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { videoPath } = yield* seedVideo("clip.mp4")
        const ffmpeg = yield* FFmpeg
        const probe = yield* ffmpeg.probeVideo(ProbeVideoRequest.make({ videoPath }))
        assertSome(probe.width, 1920)
        assertSome(probe.height, 1080)
        assertSome(probe.durationSeconds, 2)
        assertSome(probe.fps, 30)
        assertSome(probe.frameCount, 60)
        assertSome(probe.rFrameRate, 30)
        assertSome(probe.startTimeSeconds, 0.023)
        assertSome(
          O.map(A.head(probeFixture.scripted.spawns), (spawn) => spawn.command),
          "ffprobe"
        )
      }, Effect.scoped)
    )

    it.effect(
      "refuses a video path that is not a file before it spawns",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { tmpDir } = yield* seedVideo("clip.mp4")
        const ffmpeg = yield* FFmpeg
        const error = yield* ffmpeg
          .probeVideo(ProbeVideoRequest.make({ videoPath: tmpDir }))
          .pipe(Effect.flip, Effect.orDie)
        assertInclude(error.message, "Expected video input to be a file")
      }, Effect.scoped)
    )
  })

  const extractFixture = fixtureOf(0)
  it.layer(extractFixture.layer, { timeout: "30 seconds" })("extracts frames", (it) => {
    it.effect(
      "commits frames under their final names, writes the default manifest and reports each event",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
        const outDir = path.join(tmpDir, "frames")
        const from = A.length(extractFixture.scripted.spawns)
        const events = yield* Ref.make<ReadonlyArray<FFmpegEvent>>(A.empty())
        const ffmpeg = yield* FFmpeg
        const result = yield* ffmpeg.extractFramesWithEvents({
          request: ExtractFramesRequest.make({ fps: 1, outDir, videoPath }),
          onEvent: (event) => Ref.update(events, A.append(event))
        })

        strictEqual(result.frameCount, 2)
        const names = yield* namesIn(outDir)
        deepStrictEqual(names, ["extract-frames-manifest.json", "sample_frame_00000.png", "sample_frame_00001.png"])
        const manifestText = yield* fs.readFileString(path.join(outDir, "extract-frames-manifest.json"))
        const manifest = yield* ManifestText.decodeUnknownEffect(manifestText)
        strictEqual(manifest.summary.frameCount, 2)
        strictEqual(manifest.options.prefix, "sample_frame")
        const reported = yield* Ref.get(events)
        deepStrictEqual(
          A.map(reported, (event) => event.kind),
          ["Started", "Progress", "Progress", "Completed"]
        )
        deepStrictEqual(commandsAfter({ scripted: extractFixture.scripted, from }), ["ffprobe", "ffmpeg"])
      }, Effect.scoped)
    )

    it.effect(
      "refuses to overwrite an existing frame and leaves it as it was",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
        const outDir = path.join(tmpDir, "frames")
        yield* fs.makeDirectory(outDir, { recursive: true })
        yield* fs.writeFileString(path.join(outDir, "sample_frame_00000.png"), "existing")
        const ffmpeg = yield* FFmpeg
        const error = yield* ffmpeg
          .extractFrames(ExtractFramesRequest.make({ fps: 1, outDir, videoPath }))
          .pipe(Effect.flip, Effect.orDie)
        assertTrue(FFmpegError.is(error))
        assertInclude(error.message, "Refusing to overwrite existing frame output")
        const kept = yield* fs.readFileString(path.join(outDir, "sample_frame_00000.png"))
        strictEqual(kept, "existing")
      }, Effect.scoped)
    )

    it.effect(
      "refuses a manifest path outside the frame output directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
        const ffmpeg = yield* FFmpeg
        const error = yield* ffmpeg
          .extractFrames(
            ExtractFramesRequest.make({
              fps: 1,
              manifestPath: O.some(path.join(tmpDir, "elsewhere.json")),
              outDir: path.join(tmpDir, "frames"),
              videoPath
            })
          )
          .pipe(Effect.flip, Effect.orDie)
        assertInclude(error.message, "Refusing manifest path outside the frame output directory")
      }, Effect.scoped)
    )
  })

  const failingFixture = fixtureOf(7)
  it.layer(failingFixture.layer, { timeout: "30 seconds" })("a failed ffmpeg exit", (it) => {
    it.effect(
      "becomes an FFmpegError with the exit code and the trimmed output",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
        const ffmpeg = yield* FFmpeg
        const error = yield* ffmpeg
          .extractFrames(ExtractFramesRequest.make({ fps: 1, outDir: path.join(tmpDir, "frames"), videoPath }))
          .pipe(Effect.flip, Effect.orDie)
        assertInclude(error.message, "ffmpeg could not extract frames")
        assertSome(error.exitCode, 7)
        assertSome(error.stderr, "ffmpeg stderr")
      }, Effect.scoped)
    )
  })

  const captureFixture = fixtureOf(0)
  it.layer(captureFixture.layer, { timeout: "30 seconds" })("captures", (it) => {
    it.effect(
      "extracts one frame at a timestamp into the requested path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
        const outPath = path.join(tmpDir, "still.png")
        const ffmpeg = yield* FFmpeg
        const frame = yield* ffmpeg.extractFrameAt(
          ExtractFrameAtRequest.make({ outPath, timestampSeconds: 1.5, videoPath })
        )
        strictEqual(frame.fileName, "still.png")
        strictEqual(frame.index, 0)
        strictEqual(frame.requestedTimestampSeconds, 1.5)
        const written = yield* fs.readFileString(outPath)
        strictEqual(written, stagedBytes)
      }, Effect.scoped)
    )

    it.effect(
      "extracts one frame per timestamp and writes their manifest",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
        const outDir = path.join(tmpDir, "stills")
        const from = A.length(captureFixture.scripted.spawns)
        const ffmpeg = yield* FFmpeg
        const result = yield* ffmpeg.extractFramesAt(
          ExtractFramesAtRequest.make({ outDir, timestampsSeconds: [0, 1], videoPath })
        )
        strictEqual(result.frameCount, 2)
        const names = yield* namesIn(outDir)
        deepStrictEqual(names, ["extract-frames-at-manifest.json", "sample_at_00000.png", "sample_at_00001.png"])
        const manifestText = yield* fs.readFileString(path.join(outDir, "extract-frames-at-manifest.json"))
        const manifest = yield* AtManifestText.decodeUnknownEffect(manifestText)
        deepStrictEqual(manifest.options.timestampsSeconds, [0, 1])
        strictEqual(manifest.schemaVersion, "beep.ffmpeg.extract-frames-at.v1")
        strictEqual(manifest.summary.frameCount, 2)
        deepStrictEqual(
          A.map(result.frames, (frame) => frame.requestedTimestampSeconds),
          [0, 1]
        )
        const runs = spawnsAfter({ scripted: captureFixture.scripted, from })
        deepStrictEqual(
          A.map(runs, (spawn) => spawn.command),
          ["ffprobe", "ffmpeg", "ffmpeg"]
        )
        assertTrue(A.every(A.drop(runs, 1), (spawn) => seeksBeforeInput(spawn.args)))
      }, Effect.scoped)
    )

    it.effect(
      "cuts a clip without a probe, reports the committed size and refuses to overwrite it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
        const outPath = path.join(tmpDir, "clip.mp4")
        const from = A.length(captureFixture.scripted.spawns)
        const ffmpeg = yield* FFmpeg
        const request = ExtractClipRequest.make({ durationSeconds: O.some(1), outPath, startSeconds: 1.5, videoPath })
        const result = yield* ffmpeg.extractClip(request)
        strictEqual(result.fileSizeBytes, 12)
        strictEqual(result.outPath, outPath)
        assertSome(result.durationSeconds, 1)
        strictEqual(result.startSeconds, 1.5)
        const runs = spawnsAfter({ scripted: captureFixture.scripted, from })
        deepStrictEqual(
          A.map(runs, (spawn) => spawn.command),
          ["ffmpeg"]
        )
        assertTrue(A.every(runs, (spawn) => A.contains(spawn.args, "libx264")))
        const refused = yield* ffmpeg.extractClip(request).pipe(Effect.flip, Effect.orDie)
        strictEqual(refused.operation, "extractClip")
        assertInclude(refused.message, "Refusing to overwrite existing output")
      }, Effect.scoped)
    )

    it.effect(
      "renders a GIF that refuses to overwrite, and a contact sheet spreading its tiles across the probed duration",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
        const ffmpeg = yield* FFmpeg
        const gifRequest = RenderGifRequest.make({
          durationSeconds: 1,
          outPath: path.join(tmpDir, "clip.gif"),
          startSeconds: 0,
          videoPath
        })
        const gif = yield* ffmpeg.renderGif(gifRequest)
        strictEqual(gif.fileSizeBytes, 12)
        const refused = yield* ffmpeg.renderGif(gifRequest).pipe(Effect.flip, Effect.orDie)
        strictEqual(refused.operation, "renderGif")
        assertInclude(refused.message, "Refusing to overwrite existing output")
        const sheet = yield* ffmpeg.renderContactSheet(
          RenderContactSheetRequest.make({ outPath: path.join(tmpDir, "sheet.jpg"), videoPath })
        )
        strictEqual(sheet.columns, 4)
        strictEqual(sheet.rows, 4)
        strictEqual(sheet.fileSizeBytes, 12)
        const sheetArgs = O.map(A.last(captureFixture.scripted.spawns), (spawn) => spawn.args)
        assertTrue(sheetArgs.pipe(O.exists(A.contains("fps=8,scale=320:-1,tile=4x4"))))
      }, Effect.scoped)
    )

    it.effect(
      "writes container metadata with use_metadata_tags for an mp4 ending in any case, and without it for webm",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
        const ffmpeg = yield* FFmpeg
        const metadata = [MetadataPair.make({ key: "beep_session", value: "sess-1" })]
        const lastArgs = (): O.Option<ReadonlyArray<string>> =>
          O.map(A.last(captureFixture.scripted.spawns), (spawn) => spawn.args)
        yield* ffmpeg.writeContainerMetadata(
          WriteContainerMetadataRequest.make({ metadata, outPath: path.join(tmpDir, "tagged.webm"), videoPath })
        )
        assertTrue(lastArgs().pipe(O.exists(A.contains("beep_session=sess-1"))))
        assertFalse(lastArgs().pipe(O.exists(A.contains("use_metadata_tags"))))
        yield* ffmpeg.writeContainerMetadata(
          WriteContainerMetadataRequest.make({ metadata, outPath: path.join(tmpDir, "tagged.MP4"), videoPath })
        )
        assertTrue(lastArgs().pipe(O.exists(A.contains("use_metadata_tags"))))
      }, Effect.scoped)
    )

    it.effect(
      "samples region luminance, clamping each mean to the 0-255 range",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { videoPath } = yield* seedVideo("sample.mp4")
        const ffmpeg = yield* FFmpeg
        const result = yield* ffmpeg.probeRegionLuminance(
          ProbeRegionLuminanceRequest.make({ height: 8, videoPath, width: 8, x: 0, y: 0 })
        )
        deepStrictEqual(
          A.map(result.samples, (sample) => [sample.frameIndex, sample.meanLuma, sample.ptsTimeSeconds]),
          [
            [0, 16.5, 0],
            [1, 255, 0.1]
          ]
        )
      }, Effect.scoped)
    )
  })
})
