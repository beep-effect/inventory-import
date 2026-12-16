/**
 * How the FFmpeg service fails, over scripted tools and the real file system: a commit that cannot finish leaves the
 * frame directory and its manifest consistent or keeps a recovery copy, a missing input or a failed probe becomes a
 * typed failure before anything is written, a failed or empty ffmpeg run leaves no partial output, and the luminance
 * reading drops the lines it cannot read and clamps the lumas it can.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertInclude, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { FFmpeg } from "@beep/ffmpeg/FFmpeg"
import {
  ExtractClipRequest,
  ExtractFramesAtRequest,
  ProbeRegionLuminanceRequest,
  RenderContactSheetRequest,
  RenderGifRequest
} from "@beep/ffmpeg/FFmpegCapture"
import type { FFmpegError } from "@beep/ffmpeg/FFmpegError"
import { ExtractFramesRequest, ProbeVideoRequest } from "@beep/ffmpeg/FFmpegModels"

import {
  commandsAfter,
  fixtureWith,
  healthyTools,
  holdsStaging,
  namesIn,
  seedVideo,
  spawnsAfter,
  stagedBytes
} from "./support/fakeFfmpeg.ts"

/** What a case may fail with. */
type CaseFailure = FFmpegError | PlatformError.PlatformError

/** What a case needs. */
type CaseNeeds = FFmpeg | FileSystem.FileSystem | Path.Path | Scope.Scope

/** What ffprobe prints for a container that reports no duration, as a WebM recording often does. */
const durationlessProbeJson = '{"format":{},"streams":[{"height":1080,"width":1920}]}'

/** What ffprobe prints when it writes its readings as JSON numbers rather than text. */
const numericProbeJson =
  '{"format":{"duration":2},"streams":[{"avg_frame_rate":25,"height":720,"nb_frames":50,"start_time":0.5,"width":1280}]}'

/**
 * Signalstats output with an orphan luma line, a header whose frame is not a number, a negative timestamp, a luma that
 * is not a number, and lumas above and below the 8-bit range.
 */
const raggedLuminanceText =
  "lavfi.signalstats.YAVG=99.0\nframe:abc  pts:0       pts_time:0\nlavfi.signalstats.YAVG=88.0\nframe:0    pts:0       pts_time:0\nlavfi.signalstats.YAVG=300\nframe:1    pts:512     pts_time:-0.5\nlavfi.signalstats.YAVG=120\nnot a frame header and not a luma line\nframe:2    pts:1024    pts_time:0.5\nlavfi.signalstats.YAVG=.\nframe:3    pts:2048    pts_time:1\nlavfi.signalstats.YAVG=-12\n"

/** The failure a run ends with, needing what the run needs; its success is a defect. */
const failureOf = <A, R>(run: Effect.Effect<A, FFmpegError, R>): Effect.Effect<FFmpegError, never, R> =>
  run.pipe(Effect.flip, Effect.orDie)

/** Asserts a failure names the operation and carries the message. */
const assertFailure = (failure: {
  readonly error: FFmpegError
  readonly operation: string
  readonly message: string
}): void => {
  strictEqual(failure.error.operation, failure.operation)
  assertInclude(failure.error.message, failure.message)
}

/** The text of a file. */
const readsAs = Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* Effect.orDie(fs.readFileString(file))
})

/** Whether a path exists. */
const existsAt = Effect.fnUntraced(function* (file: string): Effect.fn.Return<boolean, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* Effect.orDie(fs.exists(file))
})

/** A `sample.mp4` and a `frames` directory holding the given files, in a fresh scoped directory. */
const seedFrameDir = Effect.fnUntraced(function* (
  files: ReadonlyArray<readonly [name: string, text: string]>
): Effect.fn.Return<
  { readonly outDir: string; readonly videoPath: string },
  never,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { tmpDir, videoPath } = yield* seedVideo("sample.mp4")
  const outDir = path.join(tmpDir, "frames")
  yield* Effect.orDie(fs.makeDirectory(outDir, { recursive: true }))
  yield* Effect.forEach(files, ([name, text]) => Effect.orDie(fs.writeFileString(path.join(outDir, name), text)), {
    concurrency: 1,
    discard: true
  })
  return { outDir, videoPath }
})

/** An existing GIF, with a request that renders over it. */
const existingGif = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly outPath: string; readonly request: RenderGifRequest; readonly tmpDir: string },
  never,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { tmpDir, videoPath } = yield* seedVideo("input.mp4")
  const outPath = path.join(tmpDir, "existing.gif")
  yield* Effect.orDie(fs.writeFileString(outPath, "original output"))
  const request = RenderGifRequest.make({
    durationSeconds: 1,
    fps: 1,
    outPath,
    overwrite: true,
    startSeconds: 0,
    videoPath
  })
  return { outPath, request, tmpDir }
})

/** The failure of a probe of a fresh `sample.webm`. */
const probeFailure = Effect.fnUntraced(function* (): Effect.fn.Return<FFmpegError, never, CaseNeeds> {
  const { videoPath } = yield* seedVideo("sample.webm")
  const ffmpeg = yield* FFmpeg
  return yield* failureOf(ffmpeg.probeVideo(ProbeVideoRequest.make({ videoPath })))
})

/** The failure of a clip cut from a fresh `sample.webm` into a `clips` directory, with the clip's path. */
const clipFailure = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly error: FFmpegError; readonly outPath: string },
  never,
  CaseNeeds
> {
  const path = yield* Path.Path
  const { tmpDir, videoPath } = yield* seedVideo("sample.webm")
  const outPath = path.join(tmpDir, "clips", "drag.mp4")
  const ffmpeg = yield* FFmpeg
  const error = yield* failureOf(
    ffmpeg.extractClip(
      ExtractClipRequest.make({ codec: "vp9", durationSeconds: O.some(2), outPath, startSeconds: 1.5, videoPath })
    )
  )
  return { error, outPath }
})

/** The failure of a frames-at extraction of two timestamps from a fresh `sample.webm`, with its directories. */
const framesAtFailure = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly error: FFmpegError; readonly outDir: string; readonly tmpDir: string },
  never,
  CaseNeeds
> {
  const path = yield* Path.Path
  const { tmpDir, videoPath } = yield* seedVideo("sample.webm")
  const outDir = path.join(tmpDir, "frames")
  const ffmpeg = yield* FFmpeg
  const error = yield* failureOf(
    ffmpeg.extractFramesAt(ExtractFramesAtRequest.make({ outDir, timestampsSeconds: [0.25, 1.5], videoPath }))
  )
  return { error, outDir, tmpDir }
})

/** A request to read the luminance of the top-left 128-pixel square of a video. */
const luminanceOf = (videoPath: string): ProbeRegionLuminanceRequest =>
  ProbeRegionLuminanceRequest.make({ height: 128, videoPath, width: 128, x: 0, y: 0 })

/** Where a frame-writing operation reads its video and writes its frames and manifest. */
interface FrameRequest {
  readonly manifestPath: O.Option<string>
  readonly outDir: string
  readonly videoPath: string
}

/** A frame-writing operation, the files it commits and its manifest's default name. */
interface FrameOperation {
  readonly operation: string
  readonly manifestLabel: string
  readonly frames: readonly [first: string, second: string]
  readonly manifest: string
  readonly run: (request: FrameRequest) => Effect.Effect<void, FFmpegError, FFmpeg>
}

/** The two operations that commit several frames and a manifest, each allowed to overwrite. */
const frameOperations: ReadonlyArray<FrameOperation> = [
  {
    operation: "extractFrames",
    manifestLabel: "manifest",
    frames: ["sample_frame_00000.png", "sample_frame_00001.png"],
    manifest: "extract-frames-manifest.json",
    run: Effect.fnUntraced(function* (request: FrameRequest): Effect.fn.Return<void, FFmpegError, FFmpeg> {
      const ffmpeg = yield* FFmpeg
      yield* ffmpeg.extractFrames(ExtractFramesRequest.make({ ...request, fps: 1, overwrite: true }))
    })
  },
  {
    operation: "extractFramesAt",
    manifestLabel: "timestamped manifest",
    frames: ["sample_at_00000.png", "sample_at_00001.png"],
    manifest: "extract-frames-at-manifest.json",
    run: Effect.fnUntraced(function* (request: FrameRequest): Effect.fn.Return<void, FFmpegError, FFmpeg> {
      const ffmpeg = yield* FFmpeg
      yield* ffmpeg.extractFramesAt(
        ExtractFramesAtRequest.make({ ...request, overwrite: true, timestampsSeconds: [0.25, 0.75] })
      )
    })
  }
]

describe("@beep/ffmpeg capture failures", () => {
  for (const frameOperation of frameOperations) {
    const [firstFrame, secondFrame] = frameOperation.frames
    for (const target of [firstFrame, secondFrame, frameOperation.manifest]) {
      const refusing = fixtureWith({ ...healthyTools, refusedRename: O.some(target) })
      it.layer(refusing.layer, { timeout: "30 seconds" })(`${frameOperation.operation} refused ${target}`, (it) => {
        it.effect(
          `keeps the ${frameOperation.manifestLabel} consistent when committing ${target} fails`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
            const path = yield* Path.Path
            const { outDir, videoPath } = yield* seedFrameDir([
              [target, "original artifact"],
              [frameOperation.manifest, "original manifest"]
            ])
            const manifestPath = path.join(outDir, frameOperation.manifest)
            const error = yield* failureOf(frameOperation.run({ manifestPath: O.none(), outDir, videoPath }))
            assertFailure({ error, operation: frameOperation.operation, message: "Failed to commit" })
            if (target === firstFrame) {
              const keptFrame = yield* readsAs(path.join(outDir, firstFrame))
              strictEqual(keptFrame, "original artifact")
              const keptManifest = yield* readsAs(manifestPath)
              strictEqual(keptManifest, "original manifest")
            } else {
              const manifestLeft = yield* existsAt(manifestPath)
              assertFalse(manifestLeft)
              const committedFirst = yield* readsAs(path.join(outDir, firstFrame))
              strictEqual(committedFirst, stagedBytes)
            }
            if (target === secondFrame) {
              const keptSecond = yield* readsAs(path.join(outDir, secondFrame))
              strictEqual(keptSecond, "original artifact")
            }
            const stagingLeft = yield* holdsStaging(outDir)
            assertFalse(stagingLeft)
          }, Effect.scoped)
        )
      })
    }

    const restoreRefusing = fixtureWith({
      ...healthyTools,
      refusedRename: O.some(firstFrame),
      refusesManifestRestore: true
    })
    it.layer(restoreRefusing.layer, { timeout: "30 seconds" })(`${frameOperation.operation} restore refused`, (it) => {
      it.effect(
        `retains recovery data when restoring ${frameOperation.operation} manifest fails`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
          const path = yield* Path.Path
          const { outDir, videoPath } = yield* seedFrameDir([
            ["old-manifest.json", "original manifest"],
            [firstFrame, "original frame"]
          ])
          const manifestPath = path.join(outDir, "old-manifest.json")
          const cause = yield* frameOperation
            .run({ manifestPath: O.some(manifestPath), outDir, videoPath })
            .pipe(Effect.sandbox, Effect.flip, Effect.orDie)
          const names = yield* namesIn(outDir)
          const recovery = yield* Effect.fromOption(A.findFirst(names, Str.startsWith(".beep-ffmpeg-"))).pipe(
            Effect.orDie
          )
          const backupPath = path.join(outDir, recovery, "previous-manifest.json")
          const backup = yield* readsAs(backupPath)
          strictEqual(backup, "original manifest")
          const manifestLeft = yield* existsAt(manifestPath)
          assertFalse(manifestLeft)
          const keptFrame = yield* readsAs(path.join(outDir, firstFrame))
          strictEqual(keptFrame, "original frame")
          const retained = `Recovery copy retained at "${backupPath}"`
          assertInclude(Cause.pretty(cause), retained)
          assertInclude(Cause.pretty(cause), "Failed to commit frame output")
          const first = Cause.findErrorOption(cause)
          assertTrue(
            first.pipe(
              O.exists((error) => error.operation === frameOperation.operation && Str.includes(retained)(error.message))
            )
          )
        }, Effect.scoped)
      )
    })
  }

  const healthy = fixtureWith(healthyTools)
  it.layer(healthy.layer, { timeout: "30 seconds" })("over healthy tools", (it) => {
    for (const frameOperation of frameOperations) {
      it.effect(
        `rejects a directory manifest for ${frameOperation.operation}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const [firstFrame] = frameOperation.frames
          const { outDir, videoPath } = yield* seedFrameDir([[firstFrame, "original frame"]])
          const manifestPath = path.join(outDir, "existing-manifest-directory")
          yield* fs.makeDirectory(manifestPath)
          yield* fs.writeFileString(path.join(manifestPath, "keep.txt"), "preserved directory contents")
          const error = yield* failureOf(frameOperation.run({ manifestPath: O.some(manifestPath), outDir, videoPath }))
          assertFailure({ error, operation: frameOperation.operation, message: "to be a file" })
          const kept = yield* readsAs(path.join(manifestPath, "keep.txt"))
          strictEqual(kept, "preserved directory contents")
          const keptFrame = yield* readsAs(path.join(outDir, firstFrame))
          strictEqual(keptFrame, "original frame")
          const stagingLeft = yield* holdsStaging(outDir)
          assertFalse(stagingLeft)
        }, Effect.scoped)
      )
    }

    it.effect(
      "replaces an existing output after successful encoding",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { outPath, request, tmpDir } = yield* existingGif()
        const ffmpeg = yield* FFmpeg
        yield* ffmpeg.renderGif(request)
        const written = yield* readsAs(outPath)
        strictEqual(written, stagedBytes)
        const stagingLeft = yield* holdsStaging(tmpDir)
        assertFalse(stagingLeft)
      }, Effect.scoped)
    )

    it.effect(
      "normalizes a missing video input into a typed driver failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const { tmpDir } = yield* seedVideo("sample.webm")
        const from = A.length(healthy.scripted.spawns)
        const ffmpeg = yield* FFmpeg
        const error = yield* failureOf(ffmpeg.probeRegionLuminance(luminanceOf(path.join(tmpDir, "absent.webm"))))
        assertFailure({ error, operation: "probeRegionLuminance", message: "Failed to stat video input" })
        deepStrictEqual(commandsAfter({ scripted: healthy.scripted, from }), [])
      }, Effect.scoped)
    )
  })

  const renameRefusing = fixtureWith({ ...healthyTools, refusedRename: O.some("existing.gif") })
  it.layer(renameRefusing.layer, { timeout: "30 seconds" })("a refused output rename", (it) => {
    it.effect(
      "preserves an output when replacement rename fails",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { outPath, request, tmpDir } = yield* existingGif()
        const ffmpeg = yield* FFmpeg
        const error = yield* failureOf(ffmpeg.renderGif(request))
        assertFailure({ error, operation: "renderGif", message: "Failed to commit output" })
        const kept = yield* readsAs(outPath)
        strictEqual(kept, "original output")
        const stagingLeft = yield* holdsStaging(tmpDir)
        assertFalse(stagingLeft)
      }, Effect.scoped)
    )
  })

  const probeExiting = fixtureWith({ ...healthyTools, ffprobeExit: 3 })
  it.layer(probeExiting.layer, { timeout: "30 seconds" })("a failed ffprobe exit", (it) => {
    it.effect(
      "surfaces a failed ffprobe exit with its captured process context",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const error = yield* probeFailure()
        assertFailure({ error, operation: "probeVideo", message: "ffprobe could not read video metadata" })
        assertSome(error.exitCode, 3)
        assertSome(error.stderr, "ffprobe stderr")
      }, Effect.scoped)
    )
  })

  const probeGarbled = fixtureWith({ ...healthyTools, ffprobeStdout: "<not json>" })
  it.layer(probeGarbled.layer, { timeout: "30 seconds" })("ffprobe output that is not JSON", (it) => {
    it.effect(
      "normalizes undecodable ffprobe output into a decode failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const error = yield* probeFailure()
        assertFailure({ error, operation: "probeVideo", message: "Failed to decode ffprobe JSON" })
      }, Effect.scoped)
    )
  })

  const probeNumeric = fixtureWith({ ...healthyTools, ffprobeStdout: numericProbeJson })
  it.layer(probeNumeric.layer, { timeout: "30 seconds" })("ffprobe readings as numbers", (it) => {
    it.effect(
      "reads numeric ffprobe fields as readily as string ones",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { videoPath } = yield* seedVideo("sample.webm")
        const ffmpeg = yield* FFmpeg
        const probe = yield* ffmpeg.probeVideo(ProbeVideoRequest.make({ videoPath }))
        assertSome(probe.durationSeconds, 2)
        assertSome(probe.fps, 25)
        assertSome(probe.frameCount, 50)
        assertSome(probe.startTimeSeconds, 0.5)
      }, Effect.scoped)
    )
  })

  const durationless = fixtureWith({ ...healthyTools, ffprobeStdout: durationlessProbeJson })
  it.layer(durationless.layer, { timeout: "30 seconds" })("a container that reports no duration", (it) => {
    it.effect(
      "extracts frames from a container that reports no duration",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.webm")
        const ffmpeg = yield* FFmpeg
        const result = yield* ffmpeg.extractFrames(
          ExtractFramesRequest.make({ fps: 1, outDir: path.join(tmpDir, "frames"), videoPath })
        )
        strictEqual(result.frameCount, 2)
        deepStrictEqual(
          A.map(result.frames, (frame) => frame.fileName),
          ["sample_frame_00000.png", "sample_frame_00001.png"]
        )
      }, Effect.scoped)
    )

    it.effect(
      "refuses to render a contact sheet without a positive duration",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const { tmpDir, videoPath } = yield* seedVideo("sample.webm")
        const from = A.length(durationless.scripted.spawns)
        const ffmpeg = yield* FFmpeg
        const error = yield* failureOf(
          ffmpeg.renderContactSheet(
            RenderContactSheetRequest.make({ outPath: path.join(tmpDir, "sheets", "capture.jpg"), videoPath })
          )
        )
        assertFailure({ error, operation: "renderContactSheet", message: "reported no positive duration" })
        deepStrictEqual(commandsAfter({ scripted: durationless.scripted, from }), ["ffprobe"])
      }, Effect.scoped)
    )
  })

  const ffmpegExiting = fixtureWith({ ...healthyTools, ffmpegExit: 9 })
  it.layer(ffmpegExiting.layer, { timeout: "30 seconds" })("a failed ffmpeg exit", (it) => {
    it.effect(
      "surfaces a nonzero ffmpeg exit under the failing operation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const { error, outPath } = yield* clipFailure()
        assertFailure({ error, operation: "extractClip", message: "ffmpeg could not extract a clip from" })
        assertSome(error.exitCode, 9)
        const left = yield* namesIn(path.dirname(outPath))
        deepStrictEqual(left, [])
      }, Effect.scoped)
    )

    it.effect(
      "surfaces a nonzero exit from the region luminance probe",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { videoPath } = yield* seedVideo("sample.webm")
        const ffmpeg = yield* FFmpeg
        const error = yield* failureOf(ffmpeg.probeRegionLuminance(luminanceOf(videoPath)))
        assertFailure({ error, operation: "probeRegionLuminance", message: "ffmpeg could not sample region luminance" })
        assertSome(error.exitCode, 9)
      }, Effect.scoped)
    )

    it.effect(
      "fails extract-frames-at without partial commits",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { error, outDir } = yield* framesAtFailure()
        assertFailure({ error, operation: "extractFramesAt", message: "could not extract a frame at" })
        const left = yield* namesIn(outDir)
        deepStrictEqual(left, [])
      }, Effect.scoped)
    )
  })

  const secondFailing = fixtureWith({ ...healthyTools, ffmpegExit: 7, cleanRuns: 1 })
  it.layer(secondFailing.layer, { timeout: "30 seconds" })("a second frame encode that fails", (it) => {
    it.effect(
      "cleans a staged first frame when the second encode fails",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const path = yield* Path.Path
        const from = A.length(secondFailing.scripted.spawns)
        const { error, outDir, tmpDir } = yield* framesAtFailure()
        assertFailure({ error, operation: "extractFramesAt", message: "could not extract a frame at" })
        assertSome(error.exitCode, 7)
        const left = yield* namesIn(outDir)
        deepStrictEqual(left, [])
        const top = yield* namesIn(tmpDir)
        deepStrictEqual(top, ["frames", "sample.webm"])
        const runs = spawnsAfter({ scripted: secondFailing.scripted, from })
        deepStrictEqual(
          A.map(runs, (spawn) => spawn.command),
          ["ffprobe", "ffmpeg", "ffmpeg"]
        )
        const firstStaged = A.get(runs, 1).pipe(O.flatMap((spawn) => A.last(spawn.args)))
        const stagedPath = yield* Effect.fromOption(firstStaged).pipe(Effect.orDie)
        const stagedLeft = yield* existsAt(stagedPath)
        assertFalse(stagedLeft)
        const stagingLeft = yield* existsAt(path.dirname(stagedPath))
        assertFalse(stagingLeft)
      }, Effect.scoped)
    )
  })

  const silent = fixtureWith({ ...healthyTools, writesOutput: false })
  it.layer(silent.layer, { timeout: "30 seconds" })("an ffmpeg run that writes nothing", (it) => {
    it.effect(
      "fails when ffmpeg exits cleanly without writing the output",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { error, outPath } = yield* clipFailure()
        assertFailure({ error, operation: "extractClip", message: "ffmpeg completed without producing output" })
        const written = yield* existsAt(outPath)
        assertFalse(written)
      }, Effect.scoped)
    )
  })

  const ragged = fixtureWith({ ...healthyTools, luminanceStdout: raggedLuminanceText })
  it.layer(ragged.layer, { timeout: "30 seconds" })("ragged signalstats output", (it) => {
    it.effect(
      "skips malformed frame headers, orphan luma lines, and clamps out-of-range luma",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseFailure, CaseNeeds> {
        const { videoPath } = yield* seedVideo("sample.webm")
        const ffmpeg = yield* FFmpeg
        const result = yield* ffmpeg.probeRegionLuminance(luminanceOf(videoPath))
        deepStrictEqual(
          A.map(result.samples, (sample) => [sample.frameIndex, sample.meanLuma, sample.ptsTimeSeconds]),
          [
            [0, 255, 0],
            [3, 0, 1]
          ]
        )
      }, Effect.scoped)
    )
  })
})
