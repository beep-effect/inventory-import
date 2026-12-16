/**
 * The native FFmpeg driver: probes a video with `ffprobe` and, through the spawned `ffmpeg` executable, extracts frames
 * at a rate or at chosen timestamps, cuts clips, renders GIFs and contact sheets, writes container metadata and samples
 * the luminance of a region, each output staged beside its target and committed only when ffmpeg succeeded.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { resolvePathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyService"
import { FileType } from "@beep/schema/FileType"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { FFmpegError } from "./FFmpeg.errors.ts"
import {
  ExtractClipRequest,
  ExtractClipResult,
  ExtractFrameAtRequest,
  ExtractFramesAtManifest,
  ExtractFramesAtManifestOptions,
  ExtractFramesAtRequest,
  ExtractFramesAtResult,
  FileSizeBytes,
  ProbeRegionLuminanceRequest,
  ProbeRegionLuminanceResult,
  RenderContactSheetRequest,
  RenderContactSheetResult,
  RenderGifRequest,
  RenderGifResult,
  TimestampedFrame,
  WriteContainerMetadataRequest,
  WriteContainerMetadataResult
} from "./FFmpegCapture.schema.ts"
import {
  BuildExtractFramesArgsOptions,
  BuildProbeRegionLuminanceArgsOptions,
  BuildRenderContactSheetArgsOptions,
  BuildRenderGifArgsOptions,
  BuildWriteContainerMetadataArgsOptions,
  FormatFrameFileNameOptions,
  buildExtractClipArgs,
  buildExtractFrameAtArgs,
  buildExtractFramesArgs,
  buildFfprobeArgs,
  buildProbeRegionLuminanceArgs,
  buildRenderContactSheetArgs,
  buildRenderGifArgs,
  buildWriteContainerMetadataArgs,
  formatFrameFileName
} from "./FFmpegCommand.rules.ts"
import type { FFmpegEvent, FFmpegProgressEvent, NonNegativeSeconds, PositiveFrameRate } from "./FFmpegModels.schema.ts"
import {
  ExtractFramesManifest,
  ExtractFramesManifestOptions,
  ExtractFramesManifestSummary,
  ExtractFramesRequest,
  ExtractFramesResult,
  ExtractedFrame,
  FFmpegCompletedEvent,
  FFmpegConfig,
  FFmpegConfigInput,
  FFmpegStartedEvent,
  FrameFilenamePadding,
  FrameIndex,
  ProbeVideoRequest,
  SafeFramePrefix,
  VideoProbe
} from "./FFmpegModels.schema.ts"
import { $I } from "./internal/identity.ts"
import type { ProgressState } from "./internal/readings.ts"
import {
  FfprobeOutput,
  consumeProgressChunk,
  emptyProgress,
  luminanceSamplesOf,
  outputText,
  probeFromOutput
} from "./internal/readings.ts"

/** What a run of ffmpeg that could not start or could not be read says. */
const ffmpegRunFailure = "Failed to run ffmpeg. Install ffmpeg or configure ffmpegPath."

/** What a run of ffprobe that could not start or could not be read says. */
const ffprobeRunFailure = "Failed to run ffprobe. Install ffprobe or configure ffprobePath."

/** The frame number a staged frame file name carries, read from its digits. */
const FrameIndexText = S.FiniteFromString.pipe(
  S.decodeTo(FrameIndex),
  $I.annotate("FrameIndexText", {
    description: "The frame number a staged frame file name carries, read from its digits."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** A file ending, read in lower case, of a container whose metadata ffmpeg writes through `-movflags use_metadata_tags`. */
const MetadataTagsEnding = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(
    // literal-case: file endings as a path spells them, the dot included
    LiteralKit([".m4v", ".mov", ".mp4"])
  ),
  $I.annotate("MetadataTagsEnding", {
    description: "A file ending of a container whose metadata ffmpeg writes through use_metadata_tags."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** An extract-frames manifest written as JSON text. */
const ExtractFramesManifestJson = S.fromJsonString(ExtractFramesManifest).pipe(
  $I.annotate("ExtractFramesManifestJson", { description: "An extract-frames manifest written as JSON text." }),
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

/** An extract-frames-at manifest written as JSON text. */
const ExtractFramesAtManifestJson = S.fromJsonString(ExtractFramesAtManifest).pipe(
  $I.annotate("ExtractFramesAtManifestJson", { description: "An extract-frames-at manifest written as JSON text." }),
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

/**
 * A listener for the events one frame extraction reports: started, progress and completed.
 *
 * @category models
 */
export type FFmpegEventSink = (event: FFmpegEvent) => Effect.Effect<void>

/**
 * The runtime shape of the {@link FFmpeg} service.
 *
 * @category services
 */
export interface FFmpegShape {
  /**
   * Cuts one clip out of a video and encodes it with the chosen codec preset.
   */
  readonly extractClip: (request: ExtractClipRequest) => Effect.Effect<ExtractClipResult, FFmpegError>
  /**
   * Extracts the single PNG frame shown at one timestamp.
   */
  readonly extractFrameAt: (request: ExtractFrameAtRequest) => Effect.Effect<TimestampedFrame, FFmpegError>
  /**
   * Extracts PNG frames at a fixed rate and writes their manifest.
   */
  readonly extractFrames: (request: ExtractFramesRequest) => Effect.Effect<ExtractFramesResult, FFmpegError>
  /**
   * Extracts PNG frames at a fixed rate, reporting its start, its progress and its completion to a listener.
   */
  readonly extractFramesWithEvents: (run: {
    readonly request: ExtractFramesRequest
    readonly onEvent: FFmpegEventSink
  }) => Effect.Effect<ExtractFramesResult, FFmpegError>
  /**
   * Extracts one PNG frame at each requested timestamp and writes their manifest.
   */
  readonly extractFramesAt: (request: ExtractFramesAtRequest) => Effect.Effect<ExtractFramesAtResult, FFmpegError>
  /**
   * Samples the mean luminance of one region in every frame of a video.
   */
  readonly probeRegionLuminance: (
    request: ProbeRegionLuminanceRequest
  ) => Effect.Effect<ProbeRegionLuminanceResult, FFmpegError>
  /**
   * Reads a video's dimensions, duration, frame rate and frame count with ffprobe.
   */
  readonly probeVideo: (request: ProbeVideoRequest) => Effect.Effect<VideoProbe, FFmpegError>
  /**
   * Renders a grid of evenly spaced frames into one JPEG contact sheet.
   */
  readonly renderContactSheet: (
    request: RenderContactSheetRequest
  ) => Effect.Effect<RenderContactSheetResult, FFmpegError>
  /**
   * Renders a span of a video into an animated GIF through a generated palette.
   */
  readonly renderGif: (request: RenderGifRequest) => Effect.Effect<RenderGifResult, FFmpegError>
  /**
   * Copies a video into a new container with the requested metadata written into it.
   */
  readonly writeContainerMetadata: (
    request: WriteContainerMetadataRequest
  ) => Effect.Effect<WriteContainerMetadataResult, FFmpegError>
}

/** What one finished run of a tool left behind. */
interface ProcessResult {
  readonly exitCode: number
  readonly stderr: string
  readonly stdout: string
}

/** One path a step checks, the words its failure names it by, and the operation it belongs to. */
interface PathCheck {
  readonly path: string
  readonly label: string
  readonly operation: string
}

/** The resolved paths of a single-output run: the video it reads, the output it commits, and the staged target. */
interface CapturePaths {
  readonly outPath: string
  readonly target: string
  readonly videoPath: string
}

/** What a single-output run committed: its resolved paths and the size of the committed output. */
interface CapturedOutput {
  readonly fileSizeBytes: FileSizeBytes
  readonly outPath: string
  readonly videoPath: string
}

/** The staging directory of one operation, and the effect that keeps it after a failed restore. */
interface StagingArea {
  readonly tempDir: string
  readonly preserveStaging: Effect.Effect<void>
}

/** One staged output and the place it is committed to. */
interface StagedOutput {
  readonly sourcePath: string
  readonly targetPath: string
}

/** One frame ffmpeg wrote into the staging directory. */
interface TempFrame {
  readonly index: FrameIndex
  readonly path: string
}

/** What a failed commit does with its cause: put the previous manifest back, or only fail. */
type RestoreManifest = (cause: Cause.Cause<FFmpegError>) => Effect.Effect<never, FFmpegError>

/** The resolved plan of one frame extraction. */
interface ExtractPlan {
  readonly expectedFrameCount: number
  readonly fps: PositiveFrameRate
  readonly manifestPath: string
  readonly outDir: string
  readonly overwrite: boolean
  readonly padding: FrameFilenamePadding
  readonly prefix: SafeFramePrefix
  readonly probe: VideoProbe
  readonly videoPath: string
}

/** The text a byte stream carries. */
const collectText = <E>(stream: Stream.Stream<Uint8Array, E>): Effect.Effect<string, E> =>
  stream.pipe(Stream.decodeText(), Stream.mkString)

/** The frames a probed video holds at a rate, none when its duration is unknown. */
const expectedFrameCount = (plan: { readonly probe: VideoProbe; readonly fps: number }): number =>
  O.match(plan.probe.durationSeconds, {
    onNone: () => 0,
    onSome: (seconds) => Math.max(0, Math.ceil(seconds * plan.fps))
  })

/** The zero padding that keeps every index below a count at one width, five digits at least. */
const paddingForCount = (count: number): FrameFilenamePadding =>
  FrameFilenamePadding.make(Math.max(5, Str.length(`${Math.max(0, Math.trunc(count - 1))}`)))

/** The failure of a run that ended with a nonzero exit code, with what it printed. */
const failedRun = (failure: {
  readonly command: string
  readonly message: string
  readonly operation: string
  readonly result: ProcessResult
}): FFmpegError =>
  FFmpegError.make({
    message: failure.message,
    operation: failure.operation,
    command: O.some(failure.command),
    ...printedBy(failure.result)
  })

/** The exit code and trimmed output of a finished run, as a failure carries them. */
const printedBy = (result: ProcessResult) => ({
  exitCode: O.some(result.exitCode),
  stderr: O.some(outputText(result.stderr)),
  stdout: O.some(outputText(result.stdout))
})

const makeService = Effect.fn("FFmpeg.make")(function* (
  config: FFmpegConfig
): Effect.fn.Return<FFmpegShape, never, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const commandOf = (run: {
    readonly executable: string
    readonly args: ReadonlyArray<string>
  }): ChildProcess.Command =>
    ChildProcess.make(run.executable, run.args, {
      forceKillAfter: Duration.millis(config.forceKillAfterMillis),
      stdin: "ignore",
      stderr: "pipe",
      stdout: "pipe"
    })

  const runProcess = (run: {
    readonly command: ChildProcess.Command
    readonly operation: string
    readonly message: string
    readonly readStdout: (
      stdout: Stream.Stream<Uint8Array, PlatformError.PlatformError>
    ) => Effect.Effect<string, PlatformError.PlatformError>
  }): Effect.Effect<ProcessResult, FFmpegError> =>
    spawner.spawn(run.command).pipe(
      Effect.flatMap((handle) =>
        Effect.all(
          { exitCode: handle.exitCode, stderr: collectText(handle.stderr), stdout: run.readStdout(handle.stdout) },
          { concurrency: "unbounded" }
        )
      ),
      Effect.scoped,
      Effect.mapError((cause) => FFmpegError.fromUnknown(run.operation, run.message, { cause }))
    )

  const onPath = <A>(step: {
    readonly check: PathCheck
    readonly run: Effect.Effect<A, PlatformError.PlatformError>
    readonly verb: string
  }): Effect.Effect<A, FFmpegError> =>
    step.run.pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown(
          step.check.operation,
          `Failed to ${step.verb} ${step.check.label}: "${step.check.path}"`,
          { cause }
        )
      )
    )

  const ensureFile = Effect.fn("FFmpeg.ensureFile")(function* (check: PathCheck): Effect.fn.Return<void, FFmpegError> {
    const stat = yield* onPath({ check, run: fs.stat(check.path), verb: "stat" })
    if (!FileType.is.File(stat.type)) {
      return yield* FFmpegError.make({
        message: `Expected ${check.label} to be a file: "${check.path}"`,
        operation: check.operation
      })
    }
  })

  const ensureDirectory = Effect.fn("FFmpeg.ensureDirectory")(function* (
    check: PathCheck
  ): Effect.fn.Return<void, FFmpegError> {
    const exists = yield* onPath({ check, run: fs.exists(check.path), verb: "inspect" })
    if (!exists) {
      return yield* onPath({ check, run: fs.makeDirectory(check.path, { recursive: true }), verb: "create" })
    }
    const stat = yield* onPath({ check, run: fs.stat(check.path), verb: "stat" })
    if (!FileType.is.Directory(stat.type)) {
      return yield* FFmpegError.make({
        message: `Expected ${check.label} to be a directory: "${check.path}"`,
        operation: check.operation
      })
    }
  })

  const preflightWritable = Effect.fn("FFmpeg.preflightWritable")(function* (
    check: PathCheck & { readonly overwrite: boolean }
  ): Effect.fn.Return<void, FFmpegError> {
    const exists = yield* onPath({ check, run: fs.exists(check.path), verb: "inspect" })
    if (exists && !check.overwrite) {
      return yield* FFmpegError.make({
        message: `Refusing to overwrite existing ${check.label}: "${check.path}"`,
        operation: check.operation
      })
    }
  })

  const containedManifestPath = Effect.fn("FFmpeg.containedManifestPath")(function* (place: {
    readonly chosen: O.Option<string>
    readonly fileName: string
    readonly operation: string
    readonly outDir: string
    readonly overwrite: boolean
  }): Effect.fn.Return<string, FFmpegError> {
    const candidate = O.match(place.chosen, {
      onNone: () => path.join(place.outDir, place.fileName),
      onSome: (chosen) => path.resolve(chosen)
    })
    const manifestPath = yield* resolvePathWithinRoot({ root: place.outDir, candidate }).pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown(
          place.operation,
          `Refusing manifest path outside the frame output directory: "${candidate}"`,
          { cause }
        )
      )
    )
    yield* ensureDirectory({
      path: path.dirname(manifestPath),
      label: "manifest directory",
      operation: place.operation
    })
    yield* preflightWritable({
      path: manifestPath,
      label: "manifest",
      operation: place.operation,
      overwrite: place.overwrite
    })
    return manifestPath
  })

  const prefixFor = (choice: {
    readonly chosen: O.Option<SafeFramePrefix>
    readonly operation: string
    readonly suffix: string
    readonly videoPath: string
  }): Effect.Effect<SafeFramePrefix, FFmpegError> => {
    const stem = path.basename(choice.videoPath, path.extname(choice.videoPath))
    return pipe(
      choice.chosen,
      O.orElse(() => SafeFramePrefix.decodeUnknownOption(`${Str.isNonEmpty(stem) ? stem : "video"}_${choice.suffix}`)),
      Effect.fromOption(() =>
        FFmpegError.make({
          message: `Cannot derive a safe frame prefix from "${choice.videoPath}"; pass a prefix.`,
          operation: choice.operation
        })
      )
    )
  }

  const withStagingDirectory = <Out>(staging: {
    readonly directory: string
    readonly operation: string
    readonly use: (area: StagingArea) => Effect.Effect<Out, FFmpegError>
  }): Effect.Effect<Out, FFmpegError> =>
    Effect.flatMap(Ref.make(false), (preserved) =>
      Effect.acquireUseRelease(
        fs
          .makeTempDirectory({ directory: staging.directory, prefix: `.beep-ffmpeg-${staging.operation}-` })
          .pipe(
            Effect.mapError((cause) =>
              FFmpegError.fromUnknown(
                staging.operation,
                `Failed to create temporary staging directory in "${staging.directory}".`,
                { cause }
              )
            )
          ),
        (tempDir) => staging.use({ tempDir, preserveStaging: Ref.set(preserved, true) }),
        (tempDir) =>
          preserved.pipe(
            Ref.get,
            Effect.flatMap((preserve) =>
              preserve
                ? Effect.void
                : fs
                    .remove(tempDir, { recursive: true, force: true })
                    .pipe(Effect.ignore({ log: "Debug", message: "The ffmpeg staging directory was not removed" }))
            )
          )
      )
    )

  const parkPreviousManifest = Effect.fn("FFmpeg.parkPreviousManifest")(function* (park: {
    readonly manifestPath: string
    readonly operation: string
    readonly staging: StagingArea
  }): Effect.fn.Return<RestoreManifest, FFmpegError> {
    const exists = yield* fs.exists(park.manifestPath).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown(park.operation, `Failed to inspect previous manifest: "${park.manifestPath}"`, {
          cause
        })
      )
    )
    if (!exists) {
      return Effect.failCause
    }
    yield* ensureFile({ path: park.manifestPath, label: "previous manifest", operation: park.operation })

    const backupPath = path.join(park.staging.tempDir, "previous-manifest.json")
    yield* fs.rename(park.manifestPath, backupPath).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown(park.operation, `Failed to park previous manifest: "${park.manifestPath}"`, {
          cause
        })
      )
    )
    return (cause) =>
      fs.rename(backupPath, park.manifestPath).pipe(
        Effect.tapError(() => park.staging.preserveStaging),
        Effect.mapError((restoreCause) =>
          FFmpegError.fromUnknown(
            park.operation,
            `Failed to restore previous manifest: "${park.manifestPath}". Recovery copy retained at "${backupPath}".`,
            { cause: restoreCause }
          )
        ),
        Effect.matchCauseEffect({
          onFailure: (restoreCause) => restoreCause.pipe(Cause.combine(cause), Effect.failCause),
          onSuccess: () => Effect.failCause(cause)
        })
      )
  })

  const commitStaged = Effect.fn("FFmpeg.commitStaged")(function* (commit: {
    readonly manifestPath: string
    readonly operation: string
    readonly outputs: ReadonlyArray<StagedOutput>
    readonly overwrite: boolean
    readonly staging: StagingArea
  }): Effect.fn.Return<void, FFmpegError> {
    yield* Effect.forEach(
      commit.outputs,
      (output) =>
        preflightWritable({
          path: output.targetPath,
          label: "frame output",
          operation: commit.operation,
          overwrite: commit.overwrite
        }),
      { concurrency: 1, discard: true }
    )
    const restoreManifest = yield* parkPreviousManifest({
      manifestPath: commit.manifestPath,
      operation: commit.operation,
      staging: commit.staging
    })
    const onlyFail: RestoreManifest = Effect.failCause
    yield* Effect.forEach(
      commit.outputs,
      (output, position) =>
        fs.rename(output.sourcePath, output.targetPath).pipe(
          Effect.mapError((cause) =>
            FFmpegError.fromUnknown(commit.operation, `Failed to commit frame output: "${output.targetPath}"`, {
              cause
            })
          ),
          Effect.catchCause(position === 0 ? restoreManifest : onlyFail)
        ),
      { concurrency: 1, discard: true }
    )
  })

  const commitManifest = Effect.fn("FFmpeg.commitManifest")(function* (commit: {
    readonly manifestPath: string
    readonly operation: string
    readonly tempPath: string
    readonly text: string
  }): Effect.fn.Return<void, FFmpegError> {
    yield* fs.writeFileString(commit.tempPath, `${commit.text}\n`).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown(commit.operation, `Failed to write temporary manifest: "${commit.tempPath}"`, {
          cause
        })
      )
    )
    yield* fs
      .rename(commit.tempPath, commit.manifestPath)
      .pipe(
        Effect.mapError((cause) =>
          FFmpegError.fromUnknown(commit.operation, `Failed to commit manifest: "${commit.manifestPath}"`, { cause })
        )
      )
  })

  const readTempFrames = Effect.fn("FFmpeg.readTempFrames")(function* (read: {
    readonly tempDir: string
    readonly prefix: string
  }): Effect.fn.Return<ReadonlyArray<TempFrame>, FFmpegError> {
    const names = yield* fs.readDirectory(read.tempDir).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown("extractFrames", `Failed to read temporary frame directory: "${read.tempDir}"`, {
          cause
        })
      )
    )
    const tempPrefix = `${read.prefix}_`
    const frames = pipe(
      names,
      A.map((name) =>
        pipe(
          O.liftPredicate(
            name,
            (candidate) => Str.endsWith(".png")(candidate) && Str.startsWith(tempPrefix)(candidate)
          ),
          O.flatMap((candidate) => FrameIndexText.decodeUnknownOption(Str.slice(tempPrefix.length, -4)(candidate))),
          O.map((index): TempFrame => ({ index, path: path.join(read.tempDir, name) }))
        )
      ),
      A.getSomes,
      A.sortWith((frame) => frame.index, Order.Number)
    )
    if (A.isReadonlyArrayEmpty(frames)) {
      return yield* FFmpegError.make({
        message: "ffmpeg completed without producing any PNG frames.",
        operation: "extractFrames"
      })
    }
    return frames
  })

  const collectProgress =
    (watch: { readonly expectedFrames: number; readonly onEvent: FFmpegEventSink }) =>
    (
      stdout: Stream.Stream<Uint8Array, PlatformError.PlatformError>
    ): Effect.Effect<string, PlatformError.PlatformError> =>
      Effect.flatMap(Ref.make(emptyProgress), (state) =>
        stdout.pipe(
          Stream.decodeText(),
          Stream.runForEach((chunk) =>
            Ref.modify(state, (current): readonly [ReadonlyArray<FFmpegProgressEvent>, ProgressState] => {
              const [next, events] = consumeProgressChunk({
                state: current,
                chunk,
                expectedFrames: watch.expectedFrames
              })
              return [events, next]
            }).pipe(
              Effect.flatMap((events) => Effect.forEach(events, watch.onEvent, { concurrency: 1, discard: true }))
            )
          ),
          Effect.andThen(Ref.get(state)),
          Effect.map((final) => final.stdout)
        )
      )

  const probeVideo: FFmpegShape["probeVideo"] = Effect.fn("FFmpeg.probeVideo")(function* (
    rawRequest: ProbeVideoRequest
  ): Effect.fn.Return<VideoProbe, FFmpegError> {
    const request = yield* ProbeVideoRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) => FFmpegError.fromUnknown("probeVideo", "Invalid probe video request.", { cause }))
    )
    const videoPath = path.resolve(request.videoPath)
    yield* ensureFile({ path: videoPath, label: "video input", operation: "probeVideo" })
    const result = yield* runProcess({
      command: commandOf({
        executable: config.ffprobePath,
        args: buildFfprobeArgs(ProbeVideoRequest.make({ videoPath }))
      }),
      operation: "probeVideo",
      message: ffprobeRunFailure,
      readStdout: collectText
    })
    if (result.exitCode !== 0) {
      return yield* failedRun({
        command: config.ffprobePath,
        message: `ffprobe could not read video metadata for "${videoPath}".`,
        operation: "probeVideo",
        result
      })
    }
    const output = yield* FfprobeOutput.FromJson.decodeUnknownEffect(result.stdout).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown("probeVideo", `Failed to decode ffprobe JSON for "${videoPath}".`, {
          cause,
          command: config.ffprobePath,
          stdout: result.stdout
        })
      )
    )
    return probeFromOutput({ videoPath, output })
  })

  const commitFrames = Effect.fn("FFmpeg.commitFrames")(function* (commit: {
    readonly plan: ExtractPlan
    readonly staging: StagingArea
    readonly tempFrames: ReadonlyArray<TempFrame>
  }): Effect.fn.Return<ReadonlyArray<ExtractedFrame>, FFmpegError> {
    const { plan } = commit
    const padding = paddingForCount(Math.max(plan.expectedFrameCount, A.length(commit.tempFrames)))
    const frames = A.map(commit.tempFrames, (tempFrame, position) => {
      const index = FrameIndex.make(position)
      const fileName = formatFrameFileName(FormatFrameFileNameOptions.make({ index, padding, prefix: plan.prefix }))
      const targetPath = path.join(plan.outDir, fileName)
      return {
        frame: ExtractedFrame.make({
          fileName,
          index,
          path: targetPath,
          relativePath: path.relative(plan.outDir, targetPath)
        }),
        output: { sourcePath: tempFrame.path, targetPath }
      }
    })
    yield* commitStaged({
      manifestPath: plan.manifestPath,
      operation: "extractFrames",
      outputs: A.map(frames, (planned) => planned.output),
      overwrite: plan.overwrite,
      staging: commit.staging
    })
    const committed = A.map(frames, (planned) => planned.frame)
    const text = yield* ExtractFramesManifestJson.encodeEffect(
      ExtractFramesManifest.make({
        frames: committed,
        manifestPath: plan.manifestPath,
        options: ExtractFramesManifestOptions.make({ fps: plan.fps, overwrite: plan.overwrite, prefix: plan.prefix }),
        outputDirectory: plan.outDir,
        probe: plan.probe,
        schemaVersion: "beep.ffmpeg.extract-frames.v1",
        sourceVideo: plan.videoPath,
        summary: ExtractFramesManifestSummary.make({ frameCount: A.length(committed) })
      })
    ).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown("extractFrames", `Failed to render extract-frames manifest: "${plan.manifestPath}"`, {
          cause
        })
      )
    )
    yield* commitManifest({
      manifestPath: plan.manifestPath,
      operation: "extractFrames",
      tempPath: path.join(commit.staging.tempDir, "extract-frames-manifest.json"),
      text
    })
    return committed
  })

  const extractFramesWithEvents: FFmpegShape["extractFramesWithEvents"] = Effect.fn("FFmpeg.extractFramesWithEvents")(
    function* (run: {
      readonly request: ExtractFramesRequest
      readonly onEvent: FFmpegEventSink
    }): Effect.fn.Return<ExtractFramesResult, FFmpegError> {
      const request = yield* ExtractFramesRequest.decodeUnknownEffect(run.request).pipe(
        Effect.mapError((cause) =>
          FFmpegError.fromUnknown("extractFrames", "Invalid extract-frames request.", { cause })
        )
      )
      const videoPath = path.resolve(request.videoPath)
      const outDir = path.resolve(request.outDir)
      yield* ensureFile({ path: videoPath, label: "video input", operation: "extractFrames" })
      yield* ensureDirectory({ path: outDir, label: "frame output directory", operation: "extractFrames" })
      const manifestPath = yield* containedManifestPath({
        chosen: request.manifestPath,
        fileName: "extract-frames-manifest.json",
        operation: "extractFrames",
        outDir,
        overwrite: request.overwrite
      })
      const probe = yield* probeVideo(ProbeVideoRequest.make({ videoPath }))
      const prefix = yield* prefixFor({
        chosen: request.prefix,
        operation: "extractFrames",
        suffix: "frame",
        videoPath
      })
      const expected = expectedFrameCount({ probe, fps: request.fps })
      const plan: ExtractPlan = {
        expectedFrameCount: expected,
        fps: request.fps,
        manifestPath,
        outDir,
        overwrite: request.overwrite,
        padding: paddingForCount(expected),
        prefix,
        probe,
        videoPath
      }

      return yield* withStagingDirectory({
        directory: outDir,
        operation: "extractFrames",
        use: Effect.fnUntraced(function* (staging: StagingArea): Effect.fn.Return<ExtractFramesResult, FFmpegError> {
          const args = buildExtractFramesArgs(
            BuildExtractFramesArgsOptions.make({
              fps: `${plan.fps}`,
              outputPattern: path.join(staging.tempDir, `${plan.prefix}_%0${plan.padding}d.png`),
              videoPath
            })
          )
          yield* run.onEvent(
            FFmpegStartedEvent.make({ args, command: config.ffmpegPath, kind: "Started", outDir, videoPath })
          )
          const result = yield* runProcess({
            command: commandOf({ executable: config.ffmpegPath, args }),
            operation: "extractFrames",
            message: ffmpegRunFailure,
            readStdout: collectProgress({ expectedFrames: expected, onEvent: run.onEvent })
          })
          if (result.exitCode !== 0) {
            return yield* failedRun({
              command: config.ffmpegPath,
              message: `ffmpeg could not extract frames for "${videoPath}".`,
              operation: "extractFrames",
              result
            })
          }
          const tempFrames = yield* readTempFrames({ tempDir: staging.tempDir, prefix: plan.prefix })
          const frames = yield* commitFrames({ plan, staging, tempFrames }).pipe(Effect.uninterruptible)
          const extracted = ExtractFramesResult.make({
            frameCount: A.length(frames),
            frames,
            manifestPath,
            outDir,
            videoPath
          })
          yield* run.onEvent(
            FFmpegCompletedEvent.make({
              frameCount: extracted.frameCount,
              kind: "Completed",
              manifestPath: extracted.manifestPath,
              outDir: extracted.outDir
            })
          )
          return extracted
        })
      })
    }
  )

  const extractFrames: FFmpegShape["extractFrames"] = (request) =>
    extractFramesWithEvents({ request, onEvent: () => Effect.void })

  const runCaptureOutput = Effect.fn("FFmpeg.runCaptureOutput")(function* (capture: {
    readonly argsFor: (paths: CapturePaths) => ReadonlyArray<string>
    readonly failureMessage: (videoPath: string) => string
    readonly operation: string
    readonly request: { readonly outPath: string; readonly overwrite: boolean; readonly videoPath: string }
  }): Effect.fn.Return<CapturedOutput, FFmpegError> {
    const { operation } = capture
    const videoPath = path.resolve(capture.request.videoPath)
    const outPath = path.resolve(capture.request.outPath)
    yield* ensureFile({ path: videoPath, label: "video input", operation })
    const outDir = path.dirname(outPath)
    yield* ensureDirectory({ path: outDir, label: "output directory", operation })
    yield* preflightWritable({ path: outPath, label: "output", operation, overwrite: capture.request.overwrite })

    const fileSizeBytes = yield* withStagingDirectory({
      directory: outDir,
      operation,
      use: Effect.fnUntraced(function* (staging: StagingArea): Effect.fn.Return<FileSizeBytes, FFmpegError> {
        const tempTarget = path.join(staging.tempDir, path.basename(outPath))
        const result = yield* runProcess({
          command: commandOf({
            executable: config.ffmpegPath,
            args: capture.argsFor({ outPath, target: tempTarget, videoPath })
          }),
          operation,
          message: ffmpegRunFailure,
          readStdout: collectText
        })
        if (result.exitCode !== 0) {
          return yield* failedRun({
            command: config.ffmpegPath,
            message: capture.failureMessage(videoPath),
            operation,
            result
          })
        }
        const produced = yield* fs
          .exists(tempTarget)
          .pipe(
            Effect.mapError((cause) =>
              FFmpegError.fromUnknown(operation, `Failed to inspect staged output: "${tempTarget}"`, { cause })
            )
          )
        if (!produced) {
          return yield* FFmpegError.make({
            message: `ffmpeg completed without producing output: "${outPath}"`,
            operation
          })
        }
        const stat = yield* fs
          .stat(tempTarget)
          .pipe(
            Effect.mapError((cause) =>
              FFmpegError.fromUnknown(operation, `Failed to stat staged output: "${tempTarget}"`, { cause })
            )
          )
        yield* fs.rename(tempTarget, outPath).pipe(
          Effect.mapError((cause) =>
            FFmpegError.fromUnknown(operation, `Failed to commit output: "${outPath}"`, { cause })
          ),
          Effect.uninterruptible
        )
        return FileSizeBytes.make(Number(stat.size))
      })
    })
    return { fileSizeBytes, outPath, videoPath }
  })

  const extractFrameAt: FFmpegShape["extractFrameAt"] = Effect.fn("FFmpeg.extractFrameAt")(function* (
    rawRequest: ExtractFrameAtRequest
  ): Effect.fn.Return<TimestampedFrame, FFmpegError> {
    const request = yield* ExtractFrameAtRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown("extractFrameAt", "Invalid extract-frame-at request.", { cause })
      )
    )
    const { outPath } = yield* runCaptureOutput({
      argsFor: ({ target, videoPath }) =>
        buildExtractFrameAtArgs({ outputPath: target, timestamp: `${request.timestampSeconds}`, videoPath }),
      failureMessage: (videoPath) =>
        `ffmpeg could not extract a frame at ${request.timestampSeconds}s from "${videoPath}".`,
      operation: "extractFrameAt",
      request
    })
    return TimestampedFrame.make({
      fileName: path.basename(outPath),
      index: FrameIndex.make(0),
      path: outPath,
      relativePath: path.basename(outPath),
      requestedTimestampSeconds: request.timestampSeconds
    })
  })

  const extractFramesAt: FFmpegShape["extractFramesAt"] = Effect.fn("FFmpeg.extractFramesAt")(function* (
    rawRequest: ExtractFramesAtRequest
  ): Effect.fn.Return<ExtractFramesAtResult, FFmpegError> {
    const request = yield* ExtractFramesAtRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown("extractFramesAt", "Invalid extract-frames-at request.", { cause })
      )
    )
    const videoPath = path.resolve(request.videoPath)
    const outDir = path.resolve(request.outDir)
    yield* ensureFile({ path: videoPath, label: "video input", operation: "extractFramesAt" })
    yield* ensureDirectory({ path: outDir, label: "frame output directory", operation: "extractFramesAt" })
    const manifestPath = yield* containedManifestPath({
      chosen: request.manifestPath,
      fileName: "extract-frames-at-manifest.json",
      operation: "extractFramesAt",
      outDir,
      overwrite: request.overwrite
    })
    const probe = yield* probeVideo(ProbeVideoRequest.make({ videoPath }))
    const prefix = yield* prefixFor({ chosen: request.prefix, operation: "extractFramesAt", suffix: "at", videoPath })
    const padding = paddingForCount(A.length(request.timestampsSeconds))
    const maxWidth = O.match(request.maxWidth, {
      onNone: () => ({}),
      onSome: (width) => ({ maxWidth: width })
    })

    return yield* withStagingDirectory({
      directory: outDir,
      operation: "extractFramesAt",
      use: Effect.fnUntraced(function* (staging: StagingArea): Effect.fn.Return<ExtractFramesAtResult, FFmpegError> {
        const staged = yield* Effect.forEach(
          request.timestampsSeconds,
          Effect.fnUntraced(function* (
            timestampSeconds: NonNegativeSeconds,
            position: number
          ): Effect.fn.Return<TimestampedFrame, FFmpegError> {
            const index = FrameIndex.make(position)
            const fileName = formatFrameFileName(FormatFrameFileNameOptions.make({ index, padding, prefix }))
            const tempPath = path.join(staging.tempDir, fileName)
            const targetPath = path.join(outDir, fileName)
            const result = yield* runProcess({
              command: commandOf({
                executable: config.ffmpegPath,
                args: buildExtractFrameAtArgs({
                  ...maxWidth,
                  outputPath: tempPath,
                  timestamp: `${timestampSeconds}`,
                  videoPath
                })
              }),
              operation: "extractFramesAt",
              message: ffmpegRunFailure,
              readStdout: collectText
            })
            if (result.exitCode !== 0) {
              return yield* failedRun({
                command: config.ffmpegPath,
                message: `ffmpeg could not extract a frame at ${timestampSeconds}s from "${videoPath}".`,
                operation: "extractFramesAt",
                result
              })
            }
            const produced = yield* fs.exists(tempPath).pipe(
              Effect.mapError((cause) =>
                FFmpegError.fromUnknown("extractFramesAt", `Failed to inspect staged frame: "${tempPath}"`, {
                  cause
                })
              )
            )
            if (!produced) {
              return yield* FFmpegError.make({
                message: `ffmpeg completed without producing a frame at ${timestampSeconds}s from "${videoPath}".`,
                operation: "extractFramesAt"
              })
            }
            return TimestampedFrame.make({
              fileName,
              index,
              path: targetPath,
              relativePath: path.relative(outDir, targetPath),
              requestedTimestampSeconds: timestampSeconds
            })
          }),
          { concurrency: 4 }
        )

        const committed = yield* Effect.gen(function* () {
          yield* commitStaged({
            manifestPath,
            operation: "extractFramesAt",
            outputs: A.map(staged, (frame) => ({
              sourcePath: path.join(staging.tempDir, frame.fileName),
              targetPath: frame.path
            })),
            overwrite: request.overwrite,
            staging
          })
          const text = yield* ExtractFramesAtManifestJson.encodeEffect(
            ExtractFramesAtManifest.make({
              frames: staged,
              manifestPath,
              options: ExtractFramesAtManifestOptions.make({
                overwrite: request.overwrite,
                prefix,
                timestampsSeconds: request.timestampsSeconds
              }),
              outputDirectory: outDir,
              probe,
              schemaVersion: "beep.ffmpeg.extract-frames-at.v1",
              sourceVideo: videoPath,
              summary: ExtractFramesManifestSummary.make({ frameCount: A.length(staged) })
            })
          ).pipe(
            Effect.mapError((cause) =>
              FFmpegError.fromUnknown(
                "extractFramesAt",
                `Failed to render extract-frames-at manifest: "${manifestPath}"`,
                { cause }
              )
            )
          )
          yield* commitManifest({
            manifestPath,
            operation: "extractFramesAt",
            tempPath: path.join(staging.tempDir, "extract-frames-at-manifest.json"),
            text
          })
          return staged
        }).pipe(Effect.uninterruptible)

        return ExtractFramesAtResult.make({
          frameCount: A.length(committed),
          frames: committed,
          manifestPath,
          outDir,
          videoPath
        })
      })
    })
  })

  const extractClip: FFmpegShape["extractClip"] = Effect.fn("FFmpeg.extractClip")(function* (
    rawRequest: ExtractClipRequest
  ): Effect.fn.Return<ExtractClipResult, FFmpegError> {
    const request = yield* ExtractClipRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) => FFmpegError.fromUnknown("extractClip", "Invalid extract-clip request.", { cause }))
    )
    const duration = O.match(request.durationSeconds, {
      onNone: () => ({}),
      onSome: (seconds) => ({ duration: `${seconds}` })
    })
    const captured = yield* runCaptureOutput({
      argsFor: ({ target, videoPath }) =>
        buildExtractClipArgs({
          ...duration,
          codec: request.codec,
          outputPath: target,
          start: `${request.startSeconds}`,
          videoPath
        }),
      failureMessage: (videoPath) => `ffmpeg could not extract a clip from "${videoPath}".`,
      operation: "extractClip",
      request
    })
    return ExtractClipResult.make({
      durationSeconds: request.durationSeconds,
      fileSizeBytes: captured.fileSizeBytes,
      outPath: captured.outPath,
      startSeconds: request.startSeconds,
      videoPath: captured.videoPath
    })
  })

  const renderGif: FFmpegShape["renderGif"] = Effect.fn("FFmpeg.renderGif")(function* (
    rawRequest: RenderGifRequest
  ): Effect.fn.Return<RenderGifResult, FFmpegError> {
    const request = yield* RenderGifRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) => FFmpegError.fromUnknown("renderGif", "Invalid render-gif request.", { cause }))
    )
    const captured = yield* runCaptureOutput({
      argsFor: ({ target, videoPath }) =>
        buildRenderGifArgs(
          BuildRenderGifArgsOptions.make({
            dither: request.dither,
            duration: `${request.durationSeconds}`,
            fps: `${request.fps}`,
            outputPath: target,
            start: `${request.startSeconds}`,
            videoPath,
            width: request.width
          })
        ),
      failureMessage: (videoPath) => `ffmpeg could not render a GIF from "${videoPath}".`,
      operation: "renderGif",
      request
    })
    return RenderGifResult.make(captured)
  })

  const renderContactSheet: FFmpegShape["renderContactSheet"] = Effect.fn("FFmpeg.renderContactSheet")(function* (
    rawRequest: RenderContactSheetRequest
  ): Effect.fn.Return<RenderContactSheetResult, FFmpegError> {
    const request = yield* RenderContactSheetRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown("renderContactSheet", "Invalid render-contact-sheet request.", { cause })
      )
    )
    const videoPath = path.resolve(request.videoPath)
    const probe = yield* probeVideo(ProbeVideoRequest.make({ videoPath }))
    const durationSeconds = yield* pipe(
      probe.durationSeconds,
      O.filter((seconds) => seconds > 0),
      Effect.fromOption(() =>
        FFmpegError.make({
          message: `ffprobe reported no positive duration for "${videoPath}"; remux or re-encode (extractClip) before rendering a contact sheet.`,
          operation: "renderContactSheet"
        })
      )
    )
    const sheetFps = (request.columns * request.rows) / durationSeconds
    const captured = yield* runCaptureOutput({
      argsFor: ({ target }) =>
        buildRenderContactSheetArgs(
          BuildRenderContactSheetArgsOptions.make({
            columns: request.columns,
            fps: `${sheetFps}`,
            outputPath: target,
            quality: request.quality,
            rows: request.rows,
            tileWidth: request.tileWidth,
            videoPath
          })
        ),
      failureMessage: () => `ffmpeg could not render a contact sheet from "${videoPath}".`,
      operation: "renderContactSheet",
      request
    })
    return RenderContactSheetResult.make({
      columns: request.columns,
      fileSizeBytes: captured.fileSizeBytes,
      outPath: captured.outPath,
      rows: request.rows,
      videoPath
    })
  })

  const writeContainerMetadata: FFmpegShape["writeContainerMetadata"] = Effect.fn("FFmpeg.writeContainerMetadata")(
    function* (rawRequest: WriteContainerMetadataRequest): Effect.fn.Return<WriteContainerMetadataResult, FFmpegError> {
      const request = yield* WriteContainerMetadataRequest.decodeUnknownEffect(rawRequest).pipe(
        Effect.mapError((cause) =>
          FFmpegError.fromUnknown("writeContainerMetadata", "Invalid write-container-metadata request.", { cause })
        )
      )
      const captured = yield* runCaptureOutput({
        argsFor: ({ outPath, target, videoPath }) =>
          buildWriteContainerMetadataArgs(
            BuildWriteContainerMetadataArgsOptions.make({
              metadata: request.metadata,
              outputPath: target,
              useMetadataTags: O.isSome(MetadataTagsEnding.decodeUnknownOption(path.extname(outPath))),
              videoPath
            })
          ),
        failureMessage: (videoPath) => `ffmpeg could not write container metadata for "${videoPath}".`,
        operation: "writeContainerMetadata",
        request
      })
      return WriteContainerMetadataResult.make(captured)
    }
  )

  const probeRegionLuminance: FFmpegShape["probeRegionLuminance"] = Effect.fn("FFmpeg.probeRegionLuminance")(function* (
    rawRequest: ProbeRegionLuminanceRequest
  ): Effect.fn.Return<ProbeRegionLuminanceResult, FFmpegError> {
    const request = yield* ProbeRegionLuminanceRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) =>
        FFmpegError.fromUnknown("probeRegionLuminance", "Invalid probe-region-luminance request.", { cause })
      )
    )
    const videoPath = path.resolve(request.videoPath)
    yield* ensureFile({ path: videoPath, label: "video input", operation: "probeRegionLuminance" })
    const args = buildProbeRegionLuminanceArgs(
      BuildProbeRegionLuminanceArgsOptions.make({
        height: request.height,
        videoPath,
        width: request.width,
        x: request.x,
        y: request.y
      })
    )
    const result = yield* runProcess({
      command: commandOf({ executable: config.ffmpegPath, args }),
      operation: "probeRegionLuminance",
      message: ffmpegRunFailure,
      readStdout: collectText
    })
    if (result.exitCode !== 0) {
      return yield* failedRun({
        command: config.ffmpegPath,
        message: `ffmpeg could not sample region luminance for "${videoPath}".`,
        operation: "probeRegionLuminance",
        result
      })
    }
    return ProbeRegionLuminanceResult.make({ samples: luminanceSamplesOf(result.stdout), videoPath })
  })

  return FFmpeg.of({
    extractClip,
    extractFrameAt,
    extractFrames,
    extractFramesAt,
    extractFramesWithEvents,
    probeRegionLuminance,
    probeVideo,
    renderContactSheet,
    renderGif,
    writeContainerMetadata
  })
})

/**
 * The native FFmpeg driver service, built over a child-process spawner, a file system and path operations.
 *
 * @category services
 */
export class FFmpeg extends Context.Service<FFmpeg, FFmpegShape>()($I.id("FFmpeg")) {
  /**
   * Build the {@link FFmpeg} layer, with the `ffmpeg` and `ffprobe` executables and the kill grace period the config
   * names, each defaulted when absent.
   *
   * @category layers
   */
  static readonly makeLayer = (
    config?: FFmpegConfigInput.Encoded
  ): Layer.Layer<FFmpeg, never, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path> => {
    const input = FFmpegConfigInput.make({ ...config })
    return Layer.effect(
      FFmpeg,
      makeService(
        FFmpegConfig.make({
          ffmpegPath: input.ffmpegPath,
          ffprobePath: input.ffprobePath,
          forceKillAfterMillis: input.forceKillAfterMillis
        })
      )
    )
  }
}
