/**
 * The FFmpeg driver's public payloads, the capture payloads among them, survive an encode and a decode, an optional field without a value is an
 * omitted key once encoded, and a metadata key that could smuggle another assignment is refused.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import {
  ClipCodec,
  ExtractClipRequest,
  ExtractClipResult,
  ExtractFrameAtRequest,
  ExtractFramesAtManifest,
  ExtractFramesAtRequest,
  ExtractFramesAtResult,
  FileSizeBytes,
  GifDither,
  JpegQuality,
  LumaValue,
  LuminanceSample,
  MetadataPair,
  PixelOffset,
  PositiveSeconds,
  ProbeRegionLuminanceRequest,
  ProbeRegionLuminanceResult,
  RenderContactSheetRequest,
  RenderContactSheetResult,
  RenderGifRequest,
  RenderGifResult,
  SafeMetadataKey,
  TileCount,
  TimestampedFrame,
  WriteContainerMetadataRequest,
  WriteContainerMetadataResult
} from "@beep/ffmpeg/FFmpegCapture"
import { FFmpegErrorContext, FFmpegErrorFromUnknownOptions, ProcessExitCode } from "@beep/ffmpeg/FFmpegError"
import {
  ExtractFramesManifest,
  ExtractFramesRequest,
  FFmpegEvent,
  FFmpegProgressEvent,
  FFmpegProgressPercent,
  FrameCount,
  FrameIndex,
  PositiveFrameRate,
  PositiveMilliseconds,
  ProbeVideoRequest,
  SafeFramePrefix,
  VideoDimension,
  VideoProbe
} from "@beep/ffmpeg/FFmpegModels"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

/** A video probe as its encoder writes it. */
const VideoProbeCodec = VideoProbe.pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

/** A progress event as its encoder writes it. */
const ProgressEventCodec = FFmpegProgressEvent.pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

describe("@beep/ffmpeg models round-trip", () => {
  roundTrips({ name: "PositiveFrameRate", schema: PositiveFrameRate })
  roundTrips({ name: "PositiveMilliseconds", schema: PositiveMilliseconds })
  roundTrips({ name: "SafeFramePrefix", schema: SafeFramePrefix })
  roundTrips({ name: "FrameIndex", schema: FrameIndex })
  roundTrips({ name: "FrameCount", schema: FrameCount })
  roundTrips({ name: "VideoDimension", schema: VideoDimension })
  roundTrips({ name: "FFmpegProgressPercent", schema: FFmpegProgressPercent })
  roundTrips({ name: "ProcessExitCode", schema: ProcessExitCode })
  roundTrips({ name: "ProbeVideoRequest", schema: ProbeVideoRequest })
  roundTrips({ name: "VideoProbe", schema: VideoProbe })
  roundTrips({ name: "ExtractFramesRequest", schema: ExtractFramesRequest })
  roundTrips({ name: "FFmpegProgressEvent", schema: FFmpegProgressEvent })
  roundTrips({ name: "FFmpegEvent", schema: FFmpegEvent })
  roundTrips({ name: "ExtractFramesManifest", schema: ExtractFramesManifest })
  roundTrips({ name: "ExtractFramesAtRequest", schema: ExtractFramesAtRequest })
  roundTrips({ name: "ExtractFramesAtManifest", schema: ExtractFramesAtManifest })
  roundTrips({ name: "LuminanceSample", schema: LuminanceSample })
  roundTrips({ name: "FFmpegErrorContext", schema: FFmpegErrorContext })

  it.effect.prop(
    "round-trips FFmpegErrorFromUnknownOptions through encoded form",
    [Arbitrary.schema(FFmpegErrorFromUnknownOptions).pipe(Arbitrary.filter((options) => O.isNone(options.cause)))],
    Effect.fnUntraced(function* ([options]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* FFmpegErrorFromUnknownOptions.encodeEffect(options)
      const decoded = yield* FFmpegErrorFromUnknownOptions.decodeUnknownEffect(encoded)
      assertTrue(S.toEquivalence(FFmpegErrorFromUnknownOptions)(decoded, options))
    }),
    { arbitrary: { runs: 25 } }
  )
})

describe("@beep/ffmpeg capture models round-trip", () => {
  roundTrips({ name: "PositiveSeconds", schema: PositiveSeconds })
  roundTrips({ name: "FileSizeBytes", schema: FileSizeBytes })
  roundTrips({ name: "TileCount", schema: TileCount })
  roundTrips({ name: "JpegQuality", schema: JpegQuality })
  roundTrips({ name: "PixelOffset", schema: PixelOffset })
  roundTrips({ name: "LumaValue", schema: LumaValue })
  roundTrips({ name: "SafeMetadataKey", schema: SafeMetadataKey })
  roundTrips({ name: "GifDither", schema: GifDither })
  roundTrips({ name: "ClipCodec", schema: ClipCodec })
  roundTrips({ name: "MetadataPair", schema: MetadataPair })
  roundTrips({ name: "ExtractFrameAtRequest", schema: ExtractFrameAtRequest })
  roundTrips({ name: "TimestampedFrame", schema: TimestampedFrame })
  roundTrips({ name: "ExtractFramesAtResult", schema: ExtractFramesAtResult })
  roundTrips({ name: "ExtractClipRequest", schema: ExtractClipRequest })
  roundTrips({ name: "ExtractClipResult", schema: ExtractClipResult })
  roundTrips({ name: "RenderGifRequest", schema: RenderGifRequest })
  roundTrips({ name: "RenderGifResult", schema: RenderGifResult })
  roundTrips({ name: "RenderContactSheetRequest", schema: RenderContactSheetRequest })
  roundTrips({ name: "RenderContactSheetResult", schema: RenderContactSheetResult })
  roundTrips({ name: "WriteContainerMetadataRequest", schema: WriteContainerMetadataRequest })
  roundTrips({ name: "WriteContainerMetadataResult", schema: WriteContainerMetadataResult })
  roundTrips({ name: "ProbeRegionLuminanceRequest", schema: ProbeRegionLuminanceRequest })
  roundTrips({ name: "ProbeRegionLuminanceResult", schema: ProbeRegionLuminanceResult })
})

describe("@beep/ffmpeg metadata keys", () => {
  it.effect(
    "accepts a letter-led key of letters, digits and underscores and refuses any other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const kept = yield* SafeMetadataKey.decodeUnknownEffect("BEEP_QA_SESSION_ID")
      strictEqual(kept, "BEEP_QA_SESSION_ID")
      const refused = yield* Effect.forEach(
        ["BEEP QA", "BEEP=QA", "1BEEP", ""],
        (key) => Effect.isFailure(SafeMetadataKey.decodeUnknownEffect(key)),
        { concurrency: 1 }
      )
      deepStrictEqual(refused, [true, true, true, true])
    })
  )
})

describe("@beep/ffmpeg optional fields", () => {
  it.effect(
    "encode a field without a value as an omitted key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const full = yield* VideoProbeCodec.encodeEffect(
        VideoProbe.make({
          videoPath: "./clip.mp4",
          durationSeconds: O.some(2),
          fps: O.some(30),
          frameCount: O.some(60),
          height: O.some(1080),
          width: O.some(1920)
        })
      )
      deepStrictEqual(full, {
        videoPath: "./clip.mp4",
        durationSeconds: 2,
        fps: 30,
        frameCount: 60,
        height: 1080,
        width: 1920
      })
      const bare = yield* VideoProbeCodec.encodeEffect(VideoProbe.make({ videoPath: "./clip.mp4" }))
      deepStrictEqual(bare, { videoPath: "./clip.mp4" })
      const progress = yield* ProgressEventCodec.encodeEffect(
        FFmpegProgressEvent.make({ frameCount: 1, kind: "Progress", percent: 50, progress: "continue" })
      )
      deepStrictEqual(progress, { frameCount: 1, kind: "Progress", percent: 50, progress: "continue" })
      const timedProgress = yield* ProgressEventCodec.encodeEffect(
        FFmpegProgressEvent.make({
          frameCount: 1,
          kind: "Progress",
          outTimeSeconds: O.some(0.5),
          percent: 50,
          progress: "continue",
          speed: O.some("1x")
        })
      )
      deepStrictEqual(timedProgress, {
        frameCount: 1,
        kind: "Progress",
        outTimeSeconds: 0.5,
        percent: 50,
        progress: "continue",
        speed: "1x"
      })
    })
  )
})
