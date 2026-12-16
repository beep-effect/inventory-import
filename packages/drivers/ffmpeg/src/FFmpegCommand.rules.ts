/**
 * The argument vectors of the native FFmpeg driver's commands and the names of the frames they write: checked
 * options in, the argv out, with no process, file system or media work, which stay in the service.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Fn } from "@beep/schema/Fn"

import { ClipCodec, GifDither, JpegQuality, MetadataPair, TileCount } from "./FFmpegCapture.schema.ts"
import type { ProbeVideoRequest } from "./FFmpegModels.schema.ts"
import { FrameFilenamePadding, FrameIndex, SafeFramePrefix, VideoDimension } from "./FFmpegModels.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Options for formatting one generated PNG frame filename.
 *
 * @see {@link FormatFrameFileNameOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FormatFrameFileNameOptions extends S.Opaque<
  FormatFrameFileNameOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    index: FrameIndex.pipe(S.annotateKey({ description: "Zero-based frame index to render into the filename." })),
    padding: FrameFilenamePadding.pipe(
      S.annotateKey({ description: "Minimum width used when zero-padding the frame index." })
    ),
    prefix: SafeFramePrefix.pipe(
      S.annotateKey({ description: "Safe filename prefix placed before the padded frame index." })
    )
  }).pipe(
    $I.annotate("FormatFrameFileNameOptions", {
      description: "Options for formatting one generated PNG frame filename."
    })
  )
) {}

export declare namespace FormatFrameFileNameOptions {
  /**
   * {@link FormatFrameFileNameOptions} as it is encoded: plain numbers and text.
   *
   * @see {@link FormatFrameFileNameOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly index: number
    readonly padding: number
    readonly prefix: string
  }
}

const FormatFrameFileName = Fn({
  input: FormatFrameFileNameOptions,
  output: S.String
}).pipe(
  $I.annotate("FormatFrameFileName", {
    description: "Schema-backed formatter for generated PNG frame filenames."
  })
)

/**
 * Format a generated PNG frame filename.
 *
 * @category converting
 */
export const formatFrameFileName: (options: FormatFrameFileNameOptions) => string = FormatFrameFileName.implementSync(
  (options) => `${options.prefix}_${pipe(`${options.index}`, Str.padStart(options.padding, "0"))}.png`
)

/**
 * Build ffprobe arguments for the video-probe operation.
 *
 * @category converting
 */
export const buildFfprobeArgs = (request: ProbeVideoRequest): ReadonlyArray<string> => [
  "-v",
  "error",
  "-select_streams",
  "v:0",
  "-show_entries",
  "stream=width,height,avg_frame_rate,r_frame_rate,duration,nb_frames,start_time",
  "-show_entries",
  "format=duration,start_time",
  "-of",
  "json",
  request.videoPath
]

/**
 * Options for building native ffmpeg frame extraction arguments.
 *
 * @see {@link BuildExtractFramesArgsOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BuildExtractFramesArgsOptions extends S.Opaque<
  BuildExtractFramesArgsOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fps: S.String.pipe(S.annotateKey({ description: "Frame-rate text passed to ffmpeg's fps video filter." })),
    outputPattern: S.String.pipe(
      S.annotateKey({ description: "ffmpeg image2 output pattern for generated PNG frames." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Input video path passed to the native ffmpeg command." }))
  }).pipe(
    $I.annotate("BuildExtractFramesArgsOptions", {
      description: "Options for building native ffmpeg frame extraction arguments."
    })
  )
) {}

export declare namespace BuildExtractFramesArgsOptions {
  /**
   * {@link BuildExtractFramesArgsOptions} as it is encoded.
   *
   * @see {@link BuildExtractFramesArgsOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fps: string
    readonly outputPattern: string
    readonly videoPath: string
  }
}

const BuildExtractFramesArgs = Fn({
  input: BuildExtractFramesArgsOptions,
  output: S.Array(S.String)
}).pipe(
  $I.annotate("BuildExtractFramesArgs", {
    description: "Schema-backed builder for native ffmpeg frame extraction arguments."
  })
)

/**
 * Build ffmpeg arguments for extracting PNG frames.
 *
 * @category converting
 */
export const buildExtractFramesArgs: (options: BuildExtractFramesArgsOptions) => ReadonlyArray<string> =
  BuildExtractFramesArgs.implementSync((options) => [
    "-hide_banner",
    "-nostdin",
    "-y",
    "-i",
    options.videoPath,
    "-vf",
    `fps=${options.fps}`,
    "-start_number",
    "0",
    "-progress",
    "pipe:1",
    "-nostats",
    "-f",
    "image2",
    options.outputPattern
  ])

/**
 * Options for building single-frame timestamp extraction arguments.
 *
 * @see {@link BuildExtractFrameAtArgsOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BuildExtractFrameAtArgsOptions extends S.Opaque<
  BuildExtractFrameAtArgsOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    maxWidth: S.OptionFromOptionalKey(VideoDimension).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description:
          "Optional maximum output width in pixels applied via a scale filter; absent, frames keep the source resolution."
      })
    ),
    outputPath: S.String.pipe(S.annotateKey({ description: "Destination path for the single extracted PNG frame." })),
    timestamp: S.String.pipe(
      S.annotateKey({ description: "Timestamp text (seconds) passed as an input-side -ss seek before -i." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Input video path passed to the native ffmpeg command." }))
  }).pipe(
    $I.annotate("BuildExtractFrameAtArgsOptions", {
      description: "Options for building single-frame timestamp extraction arguments."
    })
  )
) {}

export declare namespace BuildExtractFrameAtArgsOptions {
  /**
   * {@link BuildExtractFrameAtArgsOptions} as it is encoded.
   *
   * @see {@link BuildExtractFrameAtArgsOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly maxWidth?: number
    readonly outputPath: string
    readonly timestamp: string
    readonly videoPath: string
  }
}

const BuildExtractFrameAtArgs = Fn({
  input: BuildExtractFrameAtArgsOptions,
  output: S.Array(S.String)
}).pipe(
  $I.annotate("BuildExtractFrameAtArgs", {
    description: "Schema-backed builder for single-frame timestamp extraction arguments."
  })
)

/**
 * Build ffmpeg arguments for extracting one frame at an exact timestamp.
 *
 * **Details**
 *
 * Uses input-side `-ss` before `-i` (keyframe seek plus decode-discard) with
 * `-frames:v 1`, which is both fast and frame-accurate. A `maxWidth` bound
 * adds a `scale` filter that shrinks wider sources while leaving narrower
 * ones untouched, keeping strip frames inside downstream byte budgets.
 *
 * @category converting
 */
export const buildExtractFrameAtArgs: (options: BuildExtractFrameAtArgsOptions.Encoded) => ReadonlyArray<string> =
  BuildExtractFrameAtArgs.implementSync((options) => [
    "-hide_banner",
    "-nostdin",
    "-y",
    "-ss",
    options.timestamp,
    "-i",
    options.videoPath,
    "-frames:v",
    "1",
    ...O.match(options.maxWidth, {
      onNone: (): ReadonlyArray<string> => [],
      onSome: (maxWidth): ReadonlyArray<string> => ["-vf", `scale='min(iw,${maxWidth})':-2`]
    }),
    "-update",
    "1",
    options.outputPath
  ])

/** The encoder arguments of each clip preset. */
const clipCodecArgs: Readonly<Record<ClipCodec, ReadonlyArray<string>>> = {
  h264: ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart"],
  vp9: ["-c:v", "libvpx-vp9", "-crf", "32", "-b:v", "0", "-row-mt", "1"]
}

/**
 * Options for building clip extraction arguments.
 *
 * @see {@link BuildExtractClipArgsOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BuildExtractClipArgsOptions extends S.Opaque<
  BuildExtractClipArgsOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    codec: ClipCodec.pipe(S.annotateKey({ description: "Encoder preset selecting the codec argument block." })),
    duration: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description: "Optional duration text (seconds) passed as output-side -t (never -to); absent, no -t is emitted."
      })
    ),
    outputPath: S.String.pipe(S.annotateKey({ description: "Destination path for the encoded clip." })),
    start: S.String.pipe(
      S.annotateKey({ description: "Start text (seconds) passed as an input-side -ss seek before -i." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Input video path passed to the native ffmpeg command." }))
  }).pipe(
    $I.annotate("BuildExtractClipArgsOptions", {
      description: "Options for building clip extraction arguments."
    })
  )
) {}

export declare namespace BuildExtractClipArgsOptions {
  /**
   * {@link BuildExtractClipArgsOptions} as it is encoded.
   *
   * @see {@link BuildExtractClipArgsOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly codec: ClipCodec.Encoded
    readonly duration?: string
    readonly outputPath: string
    readonly start: string
    readonly videoPath: string
  }
}

const BuildExtractClipArgs = Fn({
  input: BuildExtractClipArgsOptions,
  output: S.Array(S.String)
}).pipe(
  $I.annotate("BuildExtractClipArgs", {
    description: "Schema-backed builder for clip extraction arguments."
  })
)

/**
 * Build ffmpeg arguments for cutting a re-encoded clip.
 *
 * **Details**
 *
 * Input-side `-ss` plus output `-t` (never `-to`) so the clip's timestamps
 * restart at zero — downstream frame extraction depends on that reset. When no
 * duration is supplied `-t` is omitted and the clip runs to the source end.
 *
 * @category converting
 */
export const buildExtractClipArgs: (options: BuildExtractClipArgsOptions.Encoded) => ReadonlyArray<string> =
  BuildExtractClipArgs.implementSync((options) => [
    "-hide_banner",
    "-nostdin",
    "-y",
    "-ss",
    options.start,
    "-i",
    options.videoPath,
    ...O.match(options.duration, {
      onNone: (): ReadonlyArray<string> => [],
      onSome: (duration): ReadonlyArray<string> => ["-t", duration]
    }),
    ...clipCodecArgs[options.codec],
    options.outputPath
  ])

/** The `paletteuse` dither option for a mode; bayer also sets its scale. */
const gifDitherFragment = (dither: GifDither): string =>
  GifDither.is.bayer(dither) ? "dither=bayer:bayer_scale=5" : `dither=${dither}`

/**
 * Options for building palette-optimized GIF rendering arguments.
 *
 * @see {@link BuildRenderGifArgsOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BuildRenderGifArgsOptions extends S.Opaque<BuildRenderGifArgsOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    dither: GifDither.pipe(S.annotateKey({ description: "paletteuse dithering mode; bayer adds bayer_scale=5." })),
    duration: S.String.pipe(S.annotateKey({ description: "Duration text (seconds) passed as output-side -t." })),
    fps: S.String.pipe(S.annotateKey({ description: "Frame-rate text passed to ffmpeg's fps video filter." })),
    outputPath: S.String.pipe(S.annotateKey({ description: "Destination path for the rendered GIF." })),
    start: S.String.pipe(
      S.annotateKey({ description: "Start text (seconds) passed as an input-side -ss seek before -i." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Input video path passed to the native ffmpeg command." })),
    width: VideoDimension.pipe(
      S.annotateKey({ description: "GIF pixel width scaled with lanczos; height follows the aspect ratio." })
    )
  }).pipe(
    $I.annotate("BuildRenderGifArgsOptions", {
      description: "Options for building palette-optimized GIF rendering arguments."
    })
  )
) {}

export declare namespace BuildRenderGifArgsOptions {
  /**
   * {@link BuildRenderGifArgsOptions} as it is encoded.
   *
   * @see {@link BuildRenderGifArgsOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly dither: GifDither.Encoded
    readonly duration: string
    readonly fps: string
    readonly outputPath: string
    readonly start: string
    readonly videoPath: string
    readonly width: number
  }
}

const BuildRenderGifArgs = Fn({
  input: BuildRenderGifArgsOptions,
  output: S.Array(S.String)
}).pipe(
  $I.annotate("BuildRenderGifArgs", {
    description: "Schema-backed builder for palette-optimized GIF rendering arguments."
  })
)

/**
 * Build ffmpeg arguments for rendering a palette-optimized GIF.
 *
 * **Details**
 *
 * Single-command two-pass palette flow: `palettegen=stats_mode=diff` feeds
 * `paletteuse` inside one `-filter_complex` graph.
 *
 * @category converting
 */
export const buildRenderGifArgs: (options: BuildRenderGifArgsOptions) => ReadonlyArray<string> =
  BuildRenderGifArgs.implementSync((options) => [
    "-hide_banner",
    "-nostdin",
    "-y",
    "-ss",
    options.start,
    "-i",
    options.videoPath,
    "-t",
    options.duration,
    "-filter_complex",
    `[0:v] fps=${options.fps},scale=${options.width}:-1:flags=lanczos,split [a][b];[a] palettegen=stats_mode=diff [p];[b][p] paletteuse=${gifDitherFragment(options.dither)}`,
    "-f",
    "gif",
    options.outputPath
  ])

/**
 * Options for building contact-sheet rendering arguments.
 *
 * @see {@link BuildRenderContactSheetArgsOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BuildRenderContactSheetArgsOptions extends S.Opaque<
  BuildRenderContactSheetArgsOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    columns: TileCount.pipe(S.annotateKey({ description: "Number of tile columns in the sheet grid." })),
    fps: S.String.pipe(
      S.annotateKey({ description: "Frame-rate text (cols*rows spread across the duration) for the fps filter." })
    ),
    outputPath: S.String.pipe(S.annotateKey({ description: "Destination path for the rendered sheet." })),
    quality: JpegQuality.pipe(S.annotateKey({ description: "JPEG quantizer passed as -q:v." })),
    rows: TileCount.pipe(S.annotateKey({ description: "Number of tile rows in the sheet grid." })),
    tileWidth: VideoDimension.pipe(
      S.annotateKey({ description: "Pixel width of each tile; height follows the aspect ratio." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Input video path passed to the native ffmpeg command." }))
  }).pipe(
    $I.annotate("BuildRenderContactSheetArgsOptions", {
      description: "Options for building contact-sheet rendering arguments."
    })
  )
) {}

export declare namespace BuildRenderContactSheetArgsOptions {
  /**
   * {@link BuildRenderContactSheetArgsOptions} as it is encoded.
   *
   * @see {@link BuildRenderContactSheetArgsOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly columns: number
    readonly fps: string
    readonly outputPath: string
    readonly quality: number
    readonly rows: number
    readonly tileWidth: number
    readonly videoPath: string
  }
}

const BuildRenderContactSheetArgs = Fn({
  input: BuildRenderContactSheetArgsOptions,
  output: S.Array(S.String)
}).pipe(
  $I.annotate("BuildRenderContactSheetArgs", {
    description: "Schema-backed builder for contact-sheet rendering arguments."
  })
)

/**
 * Build ffmpeg arguments for rendering a tiled contact sheet.
 *
 * @category converting
 */
export const buildRenderContactSheetArgs: (options: BuildRenderContactSheetArgsOptions) => ReadonlyArray<string> =
  BuildRenderContactSheetArgs.implementSync((options) => [
    "-hide_banner",
    "-nostdin",
    "-y",
    "-i",
    options.videoPath,
    "-vf",
    `fps=${options.fps},scale=${options.tileWidth}:-1,tile=${options.columns}x${options.rows}`,
    "-frames:v",
    "1",
    "-q:v",
    `${options.quality}`,
    options.outputPath
  ])

/**
 * Options for building container metadata remux arguments.
 *
 * @see {@link BuildWriteContainerMetadataArgsOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BuildWriteContainerMetadataArgsOptions extends S.Opaque<
  BuildWriteContainerMetadataArgsOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    metadata: S.Array(MetadataPair).pipe(
      S.annotateKey({ description: "Container metadata assignments emitted as -metadata KEY=value pairs." })
    ),
    outputPath: S.String.pipe(S.annotateKey({ description: "Destination path for the remuxed video." })),
    useMetadataTags: S.Boolean.pipe(
      S.annotateKey({ description: "Whether to append -movflags use_metadata_tags (mp4-family outputs only)." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Input video path passed to the native ffmpeg command." }))
  }).pipe(
    $I.annotate("BuildWriteContainerMetadataArgsOptions", {
      description: "Options for building container metadata remux arguments."
    })
  )
) {}

export declare namespace BuildWriteContainerMetadataArgsOptions {
  /**
   * {@link BuildWriteContainerMetadataArgsOptions} as it is encoded.
   *
   * @see {@link BuildWriteContainerMetadataArgsOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly metadata: ReadonlyArray<MetadataPair.Encoded>
    readonly outputPath: string
    readonly useMetadataTags: boolean
    readonly videoPath: string
  }
}

const BuildWriteContainerMetadataArgs = Fn({
  input: BuildWriteContainerMetadataArgsOptions,
  output: S.Array(S.String)
}).pipe(
  $I.annotate("BuildWriteContainerMetadataArgs", {
    description: "Schema-backed builder for container metadata remux arguments."
  })
)

/**
 * Build ffmpeg arguments for a metadata-writing remux.
 *
 * **Details**
 *
 * Streams are copied verbatim (`-map 0 -c copy`); each pair becomes a single
 * `-metadata KEY=value` argv element so values never pass through a shell.
 *
 * @category converting
 */
export const buildWriteContainerMetadataArgs: (
  options: BuildWriteContainerMetadataArgsOptions
) => ReadonlyArray<string> = BuildWriteContainerMetadataArgs.implementSync((options) => [
  "-hide_banner",
  "-nostdin",
  "-y",
  "-i",
  options.videoPath,
  "-map",
  "0",
  "-c",
  "copy",
  ...A.flatMap(options.metadata, (pair) => ["-metadata", `${pair.key}=${pair.value}`]),
  ...(options.useMetadataTags ? ["-movflags", "use_metadata_tags"] : []),
  options.outputPath
])

/**
 * Options for building region luminance probe arguments.
 *
 * @see {@link BuildProbeRegionLuminanceArgsOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BuildProbeRegionLuminanceArgsOptions extends S.Opaque<
  BuildProbeRegionLuminanceArgsOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    height: VideoDimension.pipe(S.annotateKey({ description: "Crop region height in pixels." })),
    videoPath: S.String.pipe(S.annotateKey({ description: "Input video path passed to the native ffmpeg command." })),
    width: VideoDimension.pipe(S.annotateKey({ description: "Crop region width in pixels." })),
    x: S.Int.pipe(S.annotateKey({ description: "Crop region left offset in pixels." })),
    y: S.Int.pipe(S.annotateKey({ description: "Crop region top offset in pixels." }))
  }).pipe(
    $I.annotate("BuildProbeRegionLuminanceArgsOptions", {
      description: "Options for building region luminance probe arguments."
    })
  )
) {}

export declare namespace BuildProbeRegionLuminanceArgsOptions {
  /**
   * {@link BuildProbeRegionLuminanceArgsOptions} as it is encoded.
   *
   * @see {@link BuildProbeRegionLuminanceArgsOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly height: number
    readonly videoPath: string
    readonly width: number
    readonly x: number
    readonly y: number
  }
}

const BuildProbeRegionLuminanceArgs = Fn({
  input: BuildProbeRegionLuminanceArgsOptions,
  output: S.Array(S.String)
}).pipe(
  $I.annotate("BuildProbeRegionLuminanceArgs", {
    description: "Schema-backed builder for region luminance probe arguments."
  })
)

/**
 * Build ffmpeg arguments for the signalstats region luminance probe.
 *
 * **Details**
 *
 * Crops the region, runs `signalstats`, and prints per-frame
 * `lavfi.signalstats.YAVG` metadata to stdout while discarding video output
 * through the null muxer.
 *
 * @category converting
 */
export const buildProbeRegionLuminanceArgs: (options: BuildProbeRegionLuminanceArgsOptions) => ReadonlyArray<string> =
  BuildProbeRegionLuminanceArgs.implementSync((options) => [
    "-hide_banner",
    "-nostdin",
    "-nostats",
    "-i",
    options.videoPath,
    "-vf",
    `crop=${options.width}:${options.height}:${options.x}:${options.y},signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG:file=-`,
    "-f",
    "null",
    "-"
  ])
