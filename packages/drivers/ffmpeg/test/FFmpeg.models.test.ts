/**
 * The FFmpeg driver's public payloads survive an encode and a decode, and an optional field without a value is an
 * omitted key once encoded.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ExtractFramesAtManifest, ExtractFramesAtRequest, LuminanceSample } from "@beep/ffmpeg/FFmpegCapture"
import { FFmpegErrorContext, ProcessExitCode } from "@beep/ffmpeg/FFmpegError"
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
  roundTrips({ name: "FFmpegEvent", schema: FFmpegEvent })
  roundTrips({ name: "ExtractFramesManifest", schema: ExtractFramesManifest })
  roundTrips({ name: "ExtractFramesAtRequest", schema: ExtractFramesAtRequest })
  roundTrips({ name: "ExtractFramesAtManifest", schema: ExtractFramesAtManifest })
  roundTrips({ name: "LuminanceSample", schema: LuminanceSample })
  roundTrips({ name: "FFmpegErrorContext", schema: FFmpegErrorContext })
})

describe("@beep/ffmpeg optional fields", () => {
  it.effect(
    "encode a field without a value as an omitted key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const full = yield* VideoProbeCodec.encodeEffect(
        VideoProbe.make({ videoPath: "./clip.mp4", durationSeconds: O.some(2), fps: O.some(30), width: O.some(1920) })
      )
      deepStrictEqual(full, { videoPath: "./clip.mp4", durationSeconds: 2, fps: 30, width: 1920 })
      const bare = yield* VideoProbeCodec.encodeEffect(VideoProbe.make({ videoPath: "./clip.mp4" }))
      deepStrictEqual(bare, { videoPath: "./clip.mp4" })
      const progress = yield* ProgressEventCodec.encodeEffect(
        FFmpegProgressEvent.make({ frameCount: 1, kind: "Progress", percent: 50, progress: "continue" })
      )
      deepStrictEqual(progress, { frameCount: 1, kind: "Progress", percent: 50, progress: "continue" })
    })
  )
})
