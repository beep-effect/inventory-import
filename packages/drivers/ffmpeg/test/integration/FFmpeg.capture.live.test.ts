/**
 * A real ffmpeg and ffprobe probe a generated test clip, extract its frames, extract a still, render a GIF and sample
 * a region's luminance; every case skips when either executable is not installed.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it } from "@effect/vitest"
import { assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { TestContext } from "vitest"

import { FFmpeg } from "@beep/ffmpeg/FFmpeg"
import { ExtractFrameAtRequest, ProbeRegionLuminanceRequest, RenderGifRequest } from "@beep/ffmpeg/FFmpegCapture"
import type { FFmpegError } from "@beep/ffmpeg/FFmpegError"
import { ExtractFramesRequest, ProbeVideoRequest } from "@beep/ffmpeg/FFmpegModels"

const SKIP_MESSAGE = "The ffmpeg or ffprobe executable was not found."

/** The services every live case runs over: the Node platform and the service built on it. */
const LiveLayer = FFmpeg.makeLayer().pipe(Layer.provideMerge(NodeServices.layer))

type LiveRequirements =
  | FFmpeg
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner
  | Scope.Scope

type LiveFailure = FFmpegError | PlatformError.PlatformError

/** Whether a failure is the platform's report that the executable does not exist. */
const isNotFound = (error: PlatformError.PlatformError): boolean =>
  Match.value(error.reason).pipe(
    Match.tag("NotFound", () => true),
    Match.orElse(() => false)
  )

/** The exit code of one run of a tool, its output read and dropped. */
const exitCodeOf = Effect.fnUntraced(function* (run: {
  readonly command: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<number, PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner | Scope.Scope> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const handle = yield* spawner.spawn(
    ChildProcess.make(run.command, run.args, { stdin: "ignore", stderr: "pipe", stdout: "pipe" })
  )
  const [, , exitCode] = yield* Effect.all(
    [Stream.runDrain(handle.stdout), Stream.runDrain(handle.stderr), handle.exitCode],
    {
      concurrency: "unbounded"
    }
  )
  return exitCode
})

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

/** A two-second 320x180 test clip at 30 fps in a fresh scoped directory, with the directory. */
const testClip = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly videoPath: string; readonly tmpDir: string },
  PlatformError.PlatformError,
  LiveRequirements
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const tmpDir = yield* fs.makeTempDirectoryScoped()
  const videoPath = path.join(tmpDir, "testsrc.mp4")
  const exitCode = yield* exitCodeOf({
    command: "ffmpeg",
    args: [
      "-hide_banner",
      "-nostdin",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=duration=2:size=320x180:rate=30",
      "-pix_fmt",
      "yuv420p",
      videoPath
    ]
  })
  strictEqual(exitCode, 0)
  return { videoPath, tmpDir }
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

    it.effect("extracts a still, renders a GIF and samples a region's luminance", (context) =>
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
          assertTrue(yield* fs.exists(still.path))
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
          const luminance = yield* ffmpeg.probeRegionLuminance(
            ProbeRegionLuminanceRequest.make({ height: 32, videoPath, width: 32, x: 0, y: 0 })
          )
          assertTrue(A.isReadonlyArrayNonEmpty(luminance.samples))
        })
      }).pipe(Effect.scoped)
    )
  })
})
