/**
 * The argument builders write the exact ffmpeg and ffprobe command lines each operation runs, with the optional parts
 * present only when their value is and each codec, dither and container given its own settings.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"

import { ExtractClipRequest, ExtractFramesAtRequest, MetadataPair } from "@beep/ffmpeg/FFmpegCapture"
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
} from "@beep/ffmpeg/FFmpegCommand"
import { ProbeVideoRequest } from "@beep/ffmpeg/FFmpegModels"

describe("@beep/ffmpeg command lines", () => {
  it("names a frame with its zero-padded index", () => {
    strictEqual(
      formatFrameFileName(FormatFrameFileNameOptions.make({ index: 7, padding: 5, prefix: "clip_frame" })),
      "clip_frame_00007.png"
    )
  })

  it("probes the requested video", () => {
    assertSome(A.last(buildFfprobeArgs(ProbeVideoRequest.make({ videoPath: "./clip.mp4" }))), "./clip.mp4")
  })

  it("extracts frames at a rate, reporting progress on stdout", () => {
    deepStrictEqual(
      buildExtractFramesArgs(
        BuildExtractFramesArgsOptions.make({
          fps: "1",
          outputPattern: "./frames/frame_%05d.png",
          videoPath: "./clip.mp4"
        })
      ),
      [
        "-hide_banner",
        "-nostdin",
        "-y",
        "-i",
        "./clip.mp4",
        "-vf",
        "fps=1",
        "-start_number",
        "0",
        "-progress",
        "pipe:1",
        "-nostats",
        "-f",
        "image2",
        "./frames/frame_%05d.png"
      ]
    )
  })

  it("extracts one frame at a timestamp, scaling down only when a maximum width is given", () => {
    deepStrictEqual(
      buildExtractFrameAtArgs({ outputPath: "./frames/frame.png", timestamp: "1.25", videoPath: "./capture.webm" }),
      [
        "-hide_banner",
        "-nostdin",
        "-y",
        "-ss",
        "1.25",
        "-i",
        "./capture.webm",
        "-frames:v",
        "1",
        "-update",
        "1",
        "./frames/frame.png"
      ]
    )
    const scaled = buildExtractFrameAtArgs({
      maxWidth: 960,
      outputPath: "./frames/frame.png",
      timestamp: "1.25",
      videoPath: "./capture.webm"
    })
    assertTrue(A.contains(scaled, "-vf"))
    assertTrue(A.contains(scaled, "scale='min(iw,960)':-2"))
  })

  it("cuts a clip per codec preset, with -t only when a duration is given", () => {
    deepStrictEqual(
      buildExtractClipArgs({
        codec: "h264",
        duration: "2",
        outputPath: "./clips/drag.mp4",
        start: "1.5",
        videoPath: "./capture.webm"
      }),
      [
        "-hide_banner",
        "-nostdin",
        "-y",
        "-ss",
        "1.5",
        "-i",
        "./capture.webm",
        "-t",
        "2",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "23",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "./clips/drag.mp4"
      ]
    )
    deepStrictEqual(
      buildExtractClipArgs({
        codec: "vp9",
        duration: "2",
        outputPath: "./clips/drag.webm",
        start: "1.5",
        videoPath: "./capture.webm"
      }),
      [
        "-hide_banner",
        "-nostdin",
        "-y",
        "-ss",
        "1.5",
        "-i",
        "./capture.webm",
        "-t",
        "2",
        "-c:v",
        "libvpx-vp9",
        "-crf",
        "32",
        "-b:v",
        "0",
        "-row-mt",
        "1",
        "./clips/drag.webm"
      ]
    )
    const whole = buildExtractClipArgs({
      codec: "h264",
      outputPath: "./clips/full.mp4",
      start: "0",
      videoPath: "./capture.webm"
    })
    assertFalse(A.contains(whole, "-t"))
    assertTrue(A.contains(whole, "libx264"))
    assertSome(A.last(whole), "./clips/full.mp4")
  })

  it("leaves the clip duration and the frame width unset when a request names none", () => {
    const clip = ExtractClipRequest.make({ outPath: "./out.mp4", startSeconds: 0, videoPath: "./capture.webm" })
    assertNone(clip.durationSeconds)
    strictEqual(clip.codec, "h264")
    assertNone(
      ExtractFramesAtRequest.make({ outDir: "./frames", timestampsSeconds: [0.5], videoPath: "./capture.webm" })
        .maxWidth
    )
  })

  it("renders a GIF through a palette, with bayer dithering at scale five and other dithers as named", () => {
    deepStrictEqual(
      buildRenderGifArgs(
        BuildRenderGifArgsOptions.make({
          dither: "bayer",
          duration: "2",
          fps: "10",
          outputPath: "./clips/drag.gif",
          start: "1.5",
          videoPath: "./capture.webm",
          width: 640
        })
      ),
      [
        "-hide_banner",
        "-nostdin",
        "-y",
        "-ss",
        "1.5",
        "-i",
        "./capture.webm",
        "-t",
        "2",
        "-filter_complex",
        "[0:v] fps=10,scale=640:-1:flags=lanczos,split [a][b];[a] palettegen=stats_mode=diff [p];[b][p] paletteuse=dither=bayer:bayer_scale=5",
        "-f",
        "gif",
        "./clips/drag.gif"
      ]
    )
    const floyd = buildRenderGifArgs(
      BuildRenderGifArgsOptions.make({
        dither: "floyd_steinberg",
        duration: "2",
        fps: "15",
        outputPath: "./clips/drag.gif",
        start: "0",
        videoPath: "./capture.webm",
        width: 480
      })
    )
    assertTrue(
      A.contains(
        floyd,
        "[0:v] fps=15,scale=480:-1:flags=lanczos,split [a][b];[a] palettegen=stats_mode=diff [p];[b][p] paletteuse=dither=floyd_steinberg"
      )
    )
  })

  it("renders a contact sheet as one tiled frame", () => {
    deepStrictEqual(
      buildRenderContactSheetArgs(
        BuildRenderContactSheetArgsOptions.make({
          columns: 4,
          fps: "8",
          outputPath: "./sheets/capture.jpg",
          quality: 5,
          rows: 4,
          tileWidth: 320,
          videoPath: "./capture.webm"
        })
      ),
      [
        "-hide_banner",
        "-nostdin",
        "-y",
        "-i",
        "./capture.webm",
        "-vf",
        "fps=8,scale=320:-1,tile=4x4",
        "-frames:v",
        "1",
        "-q:v",
        "5",
        "./sheets/capture.jpg"
      ]
    )
  })

  it("remuxes with metadata, adding use_metadata_tags only when asked", () => {
    deepStrictEqual(
      buildWriteContainerMetadataArgs(
        BuildWriteContainerMetadataArgsOptions.make({
          metadata: [
            MetadataPair.make({ key: "BEEP_QA_SESSION_ID", value: "session-42" }),
            MetadataPair.make({ key: "BEEP_QA_ROUND", value: "3" })
          ],
          outputPath: "./tagged/capture.webm",
          useMetadataTags: false,
          videoPath: "./capture.webm"
        })
      ),
      [
        "-hide_banner",
        "-nostdin",
        "-y",
        "-i",
        "./capture.webm",
        "-map",
        "0",
        "-c",
        "copy",
        "-metadata",
        "BEEP_QA_SESSION_ID=session-42",
        "-metadata",
        "BEEP_QA_ROUND=3",
        "./tagged/capture.webm"
      ]
    )
    deepStrictEqual(
      buildWriteContainerMetadataArgs(
        BuildWriteContainerMetadataArgsOptions.make({
          metadata: [MetadataPair.make({ key: "BEEP_QA_SESSION_ID", value: "session-42" })],
          outputPath: "./tagged/capture.mp4",
          useMetadataTags: true,
          videoPath: "./capture.mp4"
        })
      ),
      [
        "-hide_banner",
        "-nostdin",
        "-y",
        "-i",
        "./capture.mp4",
        "-map",
        "0",
        "-c",
        "copy",
        "-metadata",
        "BEEP_QA_SESSION_ID=session-42",
        "-movflags",
        "use_metadata_tags",
        "./tagged/capture.mp4"
      ]
    )
  })

  it("probes region luminance into a null output", () => {
    deepStrictEqual(
      buildProbeRegionLuminanceArgs(
        BuildProbeRegionLuminanceArgsOptions.make({ height: 128, videoPath: "./capture.webm", width: 128, x: 0, y: 0 })
      ),
      [
        "-hide_banner",
        "-nostdin",
        "-nostats",
        "-i",
        "./capture.webm",
        "-vf",
        "crop=128:128:0:0,signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG:file=-",
        "-f",
        "null",
        "-"
      ]
    )
  })
})
