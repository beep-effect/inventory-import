/**
 * A real ffmpeg and ffprobe probe a generated test clip, extract its frames, extract a still, render a GIF and a
 * contact sheet, sample a region's luminance, land timestamped frames where a luma ramp says they should, cut a clip
 * and write container metadata that ffprobe reads back; every case skips when either executable is not installed.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it } from "@effect/vitest"
import { assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { TestContext } from "vitest"

import { isNotFound } from "@beep/commands/Run"
import { FFmpeg } from "@beep/ffmpeg/FFmpeg"
import {
  ExtractClipRequest,
  ExtractFrameAtRequest,
  ExtractFramesAtRequest,
  MetadataPair,
  ProbeRegionLuminanceRequest,
  RenderContactSheetRequest,
  RenderGifRequest,
  WriteContainerMetadataRequest
} from "@beep/ffmpeg/FFmpegCapture"
import type { FFmpegError } from "@beep/ffmpeg/FFmpegError"
import { ExtractFramesRequest, ProbeVideoRequest } from "@beep/ffmpeg/FFmpegModels"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

const SKIP_MESSAGE = "The ffmpeg or ffprobe executable was not found."

/** The services every live case runs over: the Node platform and the service built on it. */
const LiveLayer = FFmpeg.makeLayer().pipe(Layer.provideMerge(NodeServices.layer))

type LiveRequirements =
  | FFmpeg
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner
  | Scope.Scope

type LiveFailure = FFmpegError | PlatformError.PlatformError | S.SchemaError | Cause.NoSuchElementError

/** The format tags ffprobe prints as JSON for `-show_entries format_tags`, the whitespace around them allowed as JSON allows it. */
const FormatTagsJson = S.fromJsonString(S.Struct({ format: S.Struct({ tags: S.Record(S.String, S.String) }) })).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** How long one frame of the luma ramp lasts, in seconds. */
const RAMP_FRAME_SECONDS = 0.1

/** How far a frame's luma may stray from the ramp, in seconds of the ramp. */
const LUMA_TOLERANCE_SECONDS = 0.05

/** The exit code and the standard output of one run of a tool, its standard error read and dropped. */
const runTool = Effect.fnUntraced(function* (run: {
  readonly command: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<
  { readonly exitCode: number; readonly stdout: string },
  PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const handle = yield* spawner.spawn(
    ChildProcess.make(run.command, run.args, { stdin: "ignore", stderr: "pipe", stdout: "pipe" })
  )
  const [stdout, , exitCode] = yield* Effect.all(
    [handle.stdout.pipe(Stream.decodeText(), Stream.mkString), Stream.runDrain(handle.stderr), handle.exitCode],
    { concurrency: "unbounded" }
  )
  return { exitCode, stdout }
})

/** The exit code of one run of a tool, its output read and dropped. */
const exitCodeOf = (run: {
  readonly command: string
  readonly args: ReadonlyArray<string>
}): Effect.Effect<number, PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner | Scope.Scope> =>
  runTool(run).pipe(Effect.map((result) => result.exitCode))

/** Whether a tool runs here; only its absence answers false, any other failure fails the case. */
const toolAvailable = (command: string): Effect.Effect<boolean, PlatformError.PlatformError, LiveRequirements> =>
  exitCodeOf({ command, args: ["-version"] }).pipe(
    Effect.map((exitCode) => exitCode === 0),
    Effect.catchIf(isNotFound, () => Effect.succeed(false))
  )

/** Runs a live case when ffmpeg and ffprobe are installed, and skips it otherwise. */
const whenInstalled = Effect.fnUntraced(function* (live: {
  readonly context: TestContext
  readonly body: Effect.Effect<void, LiveFailure, LiveRequirements>
}): Effect.fn.Return<void, LiveFailure, LiveRequirements> {
  const ffmpeg = yield* toolAvailable("ffmpeg")
  const ffprobe = yield* toolAvailable("ffprobe")
  yield* ffmpeg && ffprobe ? live.body : Effect.sync(() => live.context.skip(SKIP_MESSAGE))
})

/** A clip ffmpeg generates from the given source arguments, in a fresh scoped directory, with the directory. */
const generatedClip = Effect.fnUntraced(function* (clip: {
  readonly name: string
  readonly source: ReadonlyArray<string>
}): Effect.fn.Return<
  { readonly videoPath: string; readonly tmpDir: string },
  PlatformError.PlatformError,
  LiveRequirements
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const tmpDir = yield* fs.makeTempDirectoryScoped()
  const videoPath = path.join(tmpDir, clip.name)
  const exitCode = yield* exitCodeOf({
    command: "ffmpeg",
    args: ["-hide_banner", "-nostdin", "-y", ...clip.source, videoPath]
  })
  strictEqual(exitCode, 0)
  return { videoPath, tmpDir }
})

/** A two-second 320x180 test clip at 30 fps in a fresh scoped directory, with the directory. */
const testClip = (): Effect.Effect<
  { readonly videoPath: string; readonly tmpDir: string },
  PlatformError.PlatformError,
  LiveRequirements
> =>
  generatedClip({
    name: "testsrc.mp4",
    source: ["-f", "lavfi", "-i", "testsrc2=duration=2:size=320x180:rate=30", "-pix_fmt", "yuv420p"]
  })

/**
 * A two-second 64x64 clip at 10 fps whose luma climbs from black to white, so a frame's mean luma says the source time
 * it was decoded at, in a fresh scoped directory, with the directory.
 */
const lumaRampClip = (): Effect.Effect<
  { readonly videoPath: string; readonly tmpDir: string },
  PlatformError.PlatformError,
  LiveRequirements
> =>
  generatedClip({
    name: "ramp.mp4",
    source: [
      "-f",
      "lavfi",
      "-i",
      "color=black:size=64x64:rate=10:duration=2",
      "-vf",
      "geq=lum=255*T/2:cb=128:cr=128",
      "-c:v",
      "libx264",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p"
    ]
  })

/** The value of one format tag ffprobe reads from a container. */
const formatTagOf = Effect.fnUntraced(function* (read: {
  readonly path: string
  readonly tag: string
}): Effect.fn.Return<O.Option<string>, PlatformError.PlatformError | S.SchemaError, LiveRequirements> {
  const result = yield* runTool({
    command: "ffprobe",
    args: ["-v", "error", "-show_entries", `format_tags=${read.tag}`, "-of", "json", read.path]
  })
  strictEqual(result.exitCode, 0)
  const tags = yield* FormatTagsJson.decodeUnknownEffect(result.stdout)
  return R.get(tags.format.tags, read.tag)
})

describe("@beep/ffmpeg live capture", () => {
  it.layer(LiveLayer, { timeout: "60 seconds" })("a real ffmpeg", (it) => {
    it.effect("probes the clip and extracts its frames", (context) =>
      whenInstalled({
        context,
        body: Effect.gen(function* () {
          const path = yield* Path.Path
          const ffmpeg = yield* FFmpeg
          const { tmpDir, videoPath } = yield* testClip()
          const probe = yield* ffmpeg.probeVideo(ProbeVideoRequest.make({ videoPath }))
          assertSome(probe.width, 320)
          assertSome(probe.height, 180)
          const result = yield* ffmpeg.extractFrames(
            ExtractFramesRequest.make({ fps: 2, outDir: path.join(tmpDir, "frames"), videoPath })
          )
          assertTrue(result.frameCount >= 4)
        })
      }).pipe(Effect.scoped)
    )

    it.effect(
      "extracts a still, renders a GIF and a contact sheet of their real sizes, and samples luminance",
      (context) =>
        whenInstalled({
          context,
          body: Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem
            const path = yield* Path.Path
            const ffmpeg = yield* FFmpeg
            const { tmpDir, videoPath } = yield* testClip()
            const still = yield* ffmpeg.extractFrameAt(
              ExtractFrameAtRequest.make({ outPath: path.join(tmpDir, "still.png"), timestampSeconds: 1, videoPath })
            )
            const stillWritten = yield* fs.exists(still.path)
            assertTrue(stillWritten)
            const gif = yield* ffmpeg.renderGif(
              RenderGifRequest.make({
                durationSeconds: 1,
                outPath: path.join(tmpDir, "clip.gif"),
                startSeconds: 0,
                videoPath,
                width: 160
              })
            )
            assertTrue(gif.fileSizeBytes > 0)
            const gifStat = yield* fs.stat(gif.outPath)
            strictEqual(Number(gifStat.size), gif.fileSizeBytes)
            const sheet = yield* ffmpeg.renderContactSheet(
              RenderContactSheetRequest.make({ outPath: path.join(tmpDir, "sheets", "clip.jpg"), videoPath })
            )
            assertTrue(sheet.fileSizeBytes > 0)
            const sheetStat = yield* fs.stat(sheet.outPath)
            strictEqual(Number(sheetStat.size), sheet.fileSizeBytes)
            const luminance = yield* ffmpeg.probeRegionLuminance(
              ProbeRegionLuminanceRequest.make({ height: 32, videoPath, width: 32, x: 0, y: 0 })
            )
            assertTrue(A.isReadonlyArrayNonEmpty(luminance.samples))
          })
        }).pipe(Effect.scoped)
    )

    it.effect("extracts pts-accurate timestamped frames from the luma-ramp golden clip", (context) =>
      whenInstalled({
        context,
        body: Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const ffmpeg = yield* FFmpeg
          const { tmpDir, videoPath } = yield* lumaRampClip()
          const result = yield* ffmpeg.extractFramesAt(
            ExtractFramesAtRequest.make({
              outDir: path.join(tmpDir, "frames"),
              timestampsSeconds: [0.35, 1, 1.85],
              videoPath
            })
          )
          strictEqual(result.frameCount, 3)
          const manifestWritten = yield* fs.exists(result.manifestPath)
          assertTrue(manifestWritten)
          const drifts = yield* Effect.forEach(
            result.frames,
            (frame) =>
              ffmpeg
                .probeRegionLuminance(
                  ProbeRegionLuminanceRequest.make({ height: 64, videoPath: frame.path, width: 64, x: 0, y: 0 })
                )
                .pipe(
                  Effect.map((probe) =>
                    O.map(A.head(probe.samples), (sample) =>
                      Math.abs((sample.meanLuma * 2) / 255 - frame.requestedTimestampSeconds)
                    )
                  )
                ),
            { concurrency: 1 }
          )
          assertTrue(
            A.every(
              drifts,
              O.exists((drift) => drift <= RAMP_FRAME_SECONDS + LUMA_TOLERANCE_SECONDS)
            )
          )
        })
      }).pipe(Effect.scoped)
    )

    it.effect("cuts clips and round-trips BEEP_QA_SESSION_ID container metadata via ffprobe", (context) =>
      whenInstalled({
        context,
        body: Effect.gen(function* () {
          const path = yield* Path.Path
          const ffmpeg = yield* FFmpeg
          const { tmpDir, videoPath } = yield* testClip()
          const sourceProbe = yield* ffmpeg.probeVideo(ProbeVideoRequest.make({ videoPath }))
          assertSome(sourceProbe.rFrameRate, 30)
          yield* Effect.fromOption(sourceProbe.startTimeSeconds)
          const clipPath = path.join(tmpDir, "clips", "cut.webm")
          const clip = yield* ffmpeg.extractClip(
            ExtractClipRequest.make({
              codec: "vp9",
              durationSeconds: O.some(1),
              outPath: clipPath,
              startSeconds: 0.25,
              videoPath
            })
          )
          assertTrue(clip.fileSizeBytes > 0)
          const clipProbe = yield* ffmpeg.probeVideo(ProbeVideoRequest.make({ videoPath: clipPath }))
          assertTrue(clipProbe.durationSeconds.pipe(O.exists(Num.between({ minimum: 0.8, maximum: 1.2 }))))
          const metadata = [MetadataPair.make({ key: "BEEP_QA_SESSION_ID", value: "beep-qa-live-session" })]
          const tagged = yield* Effect.forEach(
            [
              { outPath: path.join(tmpDir, "tagged", "cut.webm"), source: clipPath },
              { outPath: path.join(tmpDir, "tagged", "clip.mp4"), source: videoPath }
            ],
            (target) =>
              ffmpeg
                .writeContainerMetadata(
                  WriteContainerMetadataRequest.make({ metadata, outPath: target.outPath, videoPath: target.source })
                )
                .pipe(Effect.andThen(formatTagOf({ path: target.outPath, tag: "BEEP_QA_SESSION_ID" }))),
            { concurrency: 1 }
          )
          assertTrue(
            A.every(
              tagged,
              O.exists((value) => value === "beep-qa-live-session")
            )
          )
        })
      }).pipe(Effect.scoped)
    )
  })
})
