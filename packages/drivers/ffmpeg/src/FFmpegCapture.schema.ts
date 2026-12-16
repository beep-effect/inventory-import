/**
 * The models of the FFmpeg driver's capture operations: timestamped frame extraction, clip cutting, GIF and
 * contact-sheet rendering, container metadata writing and region luminance probing, each request and its result.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import {
  ExtractFramesManifestSummary,
  FrameCount,
  FrameIndex,
  NonNegativeSeconds,
  PositiveFrameRate,
  SafeFramePrefix,
  VideoDimension,
  VideoProbe
} from "./FFmpegModels.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Positive finite duration measured in seconds.
 *
 * @see {@link PositiveSeconds.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PositiveSeconds = S.Finite.check(
  S.isGreaterThan(0, {
    title: "Positive Seconds Greater Than Zero",
    description: "Capture durations must be greater than zero seconds."
  })
).pipe(
  $I.annotate("PositiveSeconds", {
    description: "Positive finite duration measured in seconds."
  })
)

export type PositiveSeconds = typeof PositiveSeconds.Type

export declare namespace PositiveSeconds {
  /**
   * {@link PositiveSeconds} as it is encoded: the same number.
   *
   * @see {@link PositiveSeconds} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Non-negative integer file size measured in bytes.
 *
 * @see {@link FileSizeBytes.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FileSizeBytes = S.Int.check(
  S.isGreaterThanOrEqualTo(0, {
    title: "File Size Bytes Minimum",
    description: "File sizes are non-negative integer byte counts."
  })
).pipe(
  $I.annotate("FileSizeBytes", {
    description: "Non-negative integer file size measured in bytes."
  })
)

export type FileSizeBytes = typeof FileSizeBytes.Type

export declare namespace FileSizeBytes {
  /**
   * {@link FileSizeBytes} as it is encoded.
   *
   * @see {@link FileSizeBytes} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Positive integer tile-grid count for contact sheets.
 *
 * @see {@link TileCount.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const TileCount = S.Int.check(
  S.isGreaterThanOrEqualTo(1, {
    title: "Tile Count Minimum",
    description: "Contact-sheet tile grids use positive integer column and row counts."
  })
).pipe(
  $I.annotate("TileCount", {
    description: "Positive integer tile-grid count for contact sheets."
  })
)

export type TileCount = typeof TileCount.Type

export declare namespace TileCount {
  /**
   * {@link TileCount} as it is encoded.
   *
   * @see {@link TileCount} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * JPEG quantizer quality in the closed 1-31 range (1 best, 31 worst).
 *
 * @see {@link JpegQuality.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const JpegQuality = S.Int.check(
  S.makeFilterGroup(
    [
      S.isGreaterThanOrEqualTo(1, {
        title: "JPEG Quality Minimum",
        description: "ffmpeg -q:v quantizer values must be at least 1."
      }),
      S.isLessThanOrEqualTo(31, {
        title: "JPEG Quality Maximum",
        description: "ffmpeg -q:v quantizer values must not exceed 31."
      })
    ],
    {
      title: "JPEG Quality",
      description: "Checks for ffmpeg -q:v quantizer values in the closed 1-31 range."
    }
  )
).pipe(
  $I.annotate("JpegQuality", {
    description: "JPEG quantizer quality in the closed 1-31 range (1 best, 31 worst)."
  })
)

export type JpegQuality = typeof JpegQuality.Type

export declare namespace JpegQuality {
  /**
   * {@link JpegQuality} as it is encoded.
   *
   * @see {@link JpegQuality} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Non-negative integer pixel offset from a frame edge.
 *
 * @see {@link PixelOffset.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PixelOffset = S.Int.check(
  S.isGreaterThanOrEqualTo(0, {
    title: "Pixel Offset Minimum",
    description: "Crop-region pixel offsets are non-negative integers."
  })
).pipe(
  $I.annotate("PixelOffset", {
    description: "Non-negative integer pixel offset from a frame edge."
  })
)

export type PixelOffset = typeof PixelOffset.Type

export declare namespace PixelOffset {
  /**
   * {@link PixelOffset} as it is encoded.
   *
   * @see {@link PixelOffset} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Mean luma sample value in the closed 0-255 range.
 *
 * @see {@link LumaValue.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const LumaValue = S.Finite.check(
  S.makeFilterGroup(
    [
      S.isGreaterThanOrEqualTo(0, {
        title: "Luma Value Minimum",
        description: "Mean luma values must be zero or greater."
      }),
      S.isLessThanOrEqualTo(255, {
        title: "Luma Value Maximum",
        description: "Mean luma values must not exceed 255."
      })
    ],
    {
      title: "Luma Value",
      description: "Checks for mean luma values in the closed 0-255 range."
    }
  )
).pipe(
  $I.annotate("LumaValue", {
    description: "Mean luma sample value in the closed 0-255 range."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type LumaValue = typeof LumaValue.Type

export declare namespace LumaValue {
  /**
   * {@link LumaValue} as it is encoded.
   *
   * @see {@link LumaValue} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Container metadata key restricted to letters, digits, and underscores.
 *
 * **Details**
 *
 * The pattern guard blocks `=`, whitespace, and other separator characters so
 * a key can never smuggle extra ffmpeg `-metadata` assignments.
 *
 * @see {@link SafeMetadataKey.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SafeMetadataKey = S.String.check(
  S.isPattern(/^[A-Za-z][A-Za-z0-9_]*$/, {
    title: "Safe Metadata Key Pattern",
    description: "Container metadata keys must start with a letter and contain only letters, digits, and underscores."
  })
).pipe(
  $I.annotate("SafeMetadataKey", {
    description: "Container metadata key restricted to letters, digits, and underscores."
  }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

export type SafeMetadataKey = typeof SafeMetadataKey.Type

export declare namespace SafeMetadataKey {
  /**
   * {@link SafeMetadataKey} as it is encoded.
   *
   * @see {@link SafeMetadataKey} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * Dithering modes accepted by ffmpeg's paletteuse GIF filter.
 *
 * @see {@link GifDither.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const GifDither =
  // literal-case: the dithering names ffmpeg's paletteuse filter reads as written
  LiteralKit(["atkinson", "bayer", "burkes", "floyd_steinberg", "heckbert", "sierra2", "sierra2_4a", "sierra3"]).pipe(
    $I.annotate("GifDither", {
      description: "Dithering modes accepted by ffmpeg's paletteuse GIF filter."
    })
  )

export type GifDither = typeof GifDither.Type

export declare namespace GifDither {
  /**
   * {@link GifDither} as it is encoded.
   *
   * @see {@link GifDither} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "atkinson"
    | "bayer"
    | "burkes"
    | "floyd_steinberg"
    | "heckbert"
    | "sierra2"
    | "sierra2_4a"
    | "sierra3"
}

/**
 * Encoder presets available to the extract-clip operation.
 *
 * **Details**
 *
 * `h264` targets mp4 outputs; `vp9` targets webm outputs.
 *
 * @see {@link ClipCodec.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ClipCodec =
  // literal-case: the encoder preset names, each the codec ffmpeg is asked for
  LiteralKit(["h264", "vp9"]).pipe(
    $I.annotate("ClipCodec", {
      description: "Encoder presets available to the extract-clip operation."
    })
  )

export type ClipCodec = typeof ClipCodec.Type

export declare namespace ClipCodec {
  /**
   * {@link ClipCodec} as it is encoded.
   *
   * @see {@link ClipCodec} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "h264" | "vp9"
}

/**
 * A single container metadata key/value assignment.
 *
 * **Details**
 *
 * Values are passed to ffmpeg as one argv element (`-metadata KEY=value`), so
 * they never pass through a shell; only the key needs the injection guard.
 *
 * @see {@link MetadataPair.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class MetadataPair extends S.Opaque<MetadataPair, { readonly brand: unique symbol }>()(
  S.Struct({
    key: SafeMetadataKey.pipe(S.annotateKey({ description: "Pattern-guarded container metadata key." })),
    value: S.String.pipe(S.annotateKey({ description: "Container metadata value written verbatim." }))
  }).pipe(
    $I.annotate("MetadataPair", {
      description: "A single container metadata key/value assignment."
    })
  )
) {}

export declare namespace MetadataPair {
  /**
   * {@link MetadataPair} as it is encoded.
   *
   * @see {@link MetadataPair} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly value: string
  }
}

/**
 * Request to extract one frame at an exact timestamp.
 *
 * @see {@link ExtractFrameAtRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFrameAtRequest extends S.Opaque<ExtractFrameAtRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    outPath: S.String.pipe(S.annotateKey({ description: "Destination path for the extracted PNG frame." })),
    overwrite: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "Whether an existing frame output may be overwritten." }),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    timestampSeconds: NonNegativeSeconds.pipe(
      S.annotateKey({ description: "Timestamp in seconds passed as an input-side -ss seek before -i." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Video file path to extract the frame from." }))
  }).pipe(
    $I.annotate("ExtractFrameAtRequest", {
      description: "Request to extract one frame at an exact timestamp."
    })
  )
) {
  /**
   * Decode a request from an unknown value, applying its defaults.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace ExtractFrameAtRequest {
  /**
   * {@link ExtractFrameAtRequest} as it is encoded.
   *
   * @see {@link ExtractFrameAtRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly outPath: string
    readonly overwrite?: boolean
    readonly timestampSeconds: number
    readonly videoPath: string
  }
}

/**
 * A frame extracted at a requested timestamp.
 *
 * @see {@link TimestampedFrame.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TimestampedFrame extends S.Opaque<TimestampedFrame, { readonly brand: unique symbol }>()(
  S.Struct({
    fileName: S.String.pipe(S.annotateKey({ description: "Generated PNG file name for the extracted frame." })),
    index: FrameIndex.pipe(
      S.annotateKey({ description: "Zero-based position of the frame in the requested timestamp order." })
    ),
    path: S.String.pipe(S.annotateKey({ description: "Absolute or caller-visible path to the committed PNG frame." })),
    relativePath: S.String.pipe(S.annotateKey({ description: "Frame path relative to the output directory." })),
    requestedTimestampSeconds: NonNegativeSeconds.pipe(
      S.annotateKey({ description: "Timestamp in seconds the frame extraction was requested at." })
    )
  }).pipe(
    $I.annotate("TimestampedFrame", {
      description: "A frame extracted at a requested timestamp."
    })
  )
) {}

export declare namespace TimestampedFrame {
  /**
   * {@link TimestampedFrame} as it is encoded.
   *
   * @see {@link TimestampedFrame} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileName: string
    readonly index: number
    readonly path: string
    readonly relativePath: string
    readonly requestedTimestampSeconds: number
  }
}

/**
 * Request to extract frames at an explicit list of timestamps.
 *
 * @see {@link ExtractFramesAtRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFramesAtRequest extends S.Opaque<ExtractFramesAtRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    manifestPath: S.Option(S.String).pipe(
      S.withConstructorDefault(Effect.succeed(O.none<string>())),
      S.annotateKey({ description: "Optional manifest path; defaults inside the output directory when absent." }),
      S.withDecodingDefaultKey(Effect.succeed(O.none<string>()))
    ),
    maxWidth: S.Option(VideoDimension).pipe(
      S.withConstructorDefault(Effect.succeed(O.none<VideoDimension>())),
      S.annotateKey({
        description: "Optional maximum frame width in pixels; wider sources are scaled down, narrower ones untouched."
      }),
      S.withDecodingDefaultKey(Effect.succeed(O.none<VideoDimension>()))
    ),
    outDir: S.String.pipe(
      S.annotateKey({ description: "Directory where extracted PNG frames and the manifest are written." })
    ),
    overwrite: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "Whether existing frame and manifest outputs may be overwritten." }),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    prefix: S.Option(SafeFramePrefix).pipe(
      S.withConstructorDefault(Effect.succeed(O.none<SafeFramePrefix>())),
      S.annotateKey({ description: "Optional safe filename prefix for generated PNG frames." }),
      S.withDecodingDefaultKey(Effect.succeed(O.none<SafeFramePrefix>()))
    ),
    timestampsSeconds: S.Array(NonNegativeSeconds)
      .check(
        S.isMinLength(1, {
          title: "Extract Frames At Timestamps Non Empty",
          description: "Timestamped extraction requires at least one timestamp."
        })
      )
      .pipe(S.annotateKey({ description: "Timestamps in seconds to extract, one ffmpeg spawn per entry." })),
    videoPath: S.String.pipe(S.annotateKey({ description: "Video file path to extract frames from." }))
  }).pipe(
    $I.annotate("ExtractFramesAtRequest", {
      description: "Request to extract frames at an explicit list of timestamps."
    })
  )
) {
  /**
   * Decode a request from an unknown value, applying its defaults.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace ExtractFramesAtRequest {
  /**
   * {@link ExtractFramesAtRequest} as it is encoded.
   *
   * @see {@link ExtractFramesAtRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly manifestPath?: O.Option<string>
    readonly maxWidth?: O.Option<number>
    readonly outDir: string
    readonly overwrite?: boolean
    readonly prefix?: O.Option<string>
    readonly timestampsSeconds: ReadonlyArray<number>
    readonly videoPath: string
  }
}

/**
 * Options recorded in an extract-frames-at manifest.
 *
 * @see {@link ExtractFramesAtManifestOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFramesAtManifestOptions extends S.Opaque<
  ExtractFramesAtManifestOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    overwrite: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the extraction run allowed overwriting outputs." })
    ),
    prefix: SafeFramePrefix.pipe(S.annotateKey({ description: "Safe filename prefix used for generated PNG frames." })),
    timestampsSeconds: S.Array(NonNegativeSeconds).pipe(
      S.annotateKey({ description: "Requested timestamps in seconds recorded for reproducibility." })
    )
  }).pipe(
    $I.annotate("ExtractFramesAtManifestOptions", {
      description: "Options recorded in an extract-frames-at manifest."
    })
  )
) {}

export declare namespace ExtractFramesAtManifestOptions {
  /**
   * {@link ExtractFramesAtManifestOptions} as it is encoded.
   *
   * @see {@link ExtractFramesAtManifestOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly overwrite: boolean
    readonly prefix: string
    readonly timestampsSeconds: ReadonlyArray<number>
  }
}

/**
 * JSON manifest written by a successful extract-frames-at run.
 *
 * @see {@link ExtractFramesAtManifest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFramesAtManifest extends S.Opaque<ExtractFramesAtManifest, { readonly brand: unique symbol }>()(
  S.Struct({
    frames: S.Array(TimestampedFrame).pipe(S.annotateKey({ description: "Committed timestamped frame records." })),
    manifestPath: S.String.pipe(S.annotateKey({ description: "Path where this manifest was written." })),
    options: ExtractFramesAtManifestOptions.pipe(
      S.annotateKey({ description: "Extraction options recorded for reproducibility." })
    ),
    outputDirectory: S.String.pipe(S.annotateKey({ description: "Directory containing the committed frame files." })),
    probe: VideoProbe.pipe(S.annotateKey({ description: "Video metadata observed before extraction." })),
    // literal-case: the manifest format's version, written into the JSON file as it reads
    schemaVersion: S.tag("beep.ffmpeg.extract-frames-at.v1").pipe(
      S.annotateKey({ description: "Manifest schema version literal." })
    ),
    sourceVideo: S.String.pipe(S.annotateKey({ description: "Resolved source video path used for extraction." })),
    summary: ExtractFramesManifestSummary.pipe(
      S.annotateKey({ description: "Aggregate frame counts for the extraction run." })
    )
  }).pipe(
    $I.annotate("ExtractFramesAtManifest", {
      description: "JSON manifest written by a successful extract-frames-at run."
    })
  )
) {
  /**
   * Encode a manifest into its JSON-safe shape.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ExtractFramesAtManifest {
  /**
   * {@link ExtractFramesAtManifest} as it is encoded.
   *
   * @see {@link ExtractFramesAtManifest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly frames: ReadonlyArray<TimestampedFrame.Encoded>
    readonly manifestPath: string
    readonly options: ExtractFramesAtManifestOptions.Encoded
    readonly outputDirectory: string
    readonly probe: VideoProbe.Encoded
    readonly schemaVersion: "beep.ffmpeg.extract-frames-at.v1"
    readonly sourceVideo: string
    readonly summary: ExtractFramesManifestSummary.Encoded
  }
}

/**
 * Result returned after timestamped frames and manifest have been committed.
 *
 * @see {@link ExtractFramesAtResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFramesAtResult extends S.Opaque<ExtractFramesAtResult, { readonly brand: unique symbol }>()(
  S.Struct({
    frameCount: FrameCount.pipe(S.annotateKey({ description: "Number of committed PNG frames." })),
    frames: S.Array(TimestampedFrame).pipe(S.annotateKey({ description: "Committed timestamped frame records." })),
    manifestPath: S.String.pipe(S.annotateKey({ description: "Path to the committed extract-frames-at manifest." })),
    outDir: S.String.pipe(S.annotateKey({ description: "Directory containing the committed outputs." })),
    videoPath: S.String.pipe(S.annotateKey({ description: "Resolved source video path used for extraction." }))
  }).pipe(
    $I.annotate("ExtractFramesAtResult", {
      description: "Result returned after timestamped frames and manifest have been committed."
    })
  )
) {}

export declare namespace ExtractFramesAtResult {
  /**
   * {@link ExtractFramesAtResult} as it is encoded.
   *
   * @see {@link ExtractFramesAtResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly frameCount: number
    readonly frames: ReadonlyArray<TimestampedFrame.Encoded>
    readonly manifestPath: string
    readonly outDir: string
    readonly videoPath: string
  }
}

/**
 * Request to cut a re-encoded clip out of a video.
 *
 * **Details**
 *
 * Uses input-side `-ss` plus output `-t` (never `-to`) so clip timestamps
 * restart at zero. When `durationSeconds` is absent no `-t` is emitted and the
 * clip runs to the end of the source — the remux path duration-less recordings
 * depend on to preserve their full span.
 *
 * @see {@link ExtractClipRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractClipRequest extends S.Opaque<ExtractClipRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    codec: ClipCodec.pipe(
      S.withConstructorDefault(Effect.succeed(ClipCodec.Enum.h264)),
      S.annotateKey({ description: "Encoder preset; h264 targets mp4 outputs, vp9 targets webm outputs." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(ClipCodec.Enum.h264))
    ),
    durationSeconds: S.Option(PositiveSeconds).pipe(
      S.withConstructorDefault(Effect.succeed(O.none<PositiveSeconds>())),
      S.annotateKey({
        description:
          "Optional clip duration in seconds passed as output-side -t; absent, the clip runs to the end of the source."
      }),
      S.withDecodingDefaultKey(Effect.succeed(O.none<PositiveSeconds>()))
    ),
    outPath: S.String.pipe(S.annotateKey({ description: "Destination path for the encoded clip." })),
    overwrite: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "Whether an existing clip output may be overwritten." }),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    startSeconds: NonNegativeSeconds.pipe(
      S.annotateKey({ description: "Clip start in seconds passed as an input-side -ss seek before -i." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Video file path to cut the clip from." }))
  }).pipe(
    $I.annotate("ExtractClipRequest", {
      description: "Request to cut a re-encoded clip out of a video."
    })
  )
) {
  /**
   * Decode a request from an unknown value, applying its defaults.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace ExtractClipRequest {
  /**
   * {@link ExtractClipRequest} as it is encoded.
   *
   * @see {@link ExtractClipRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly codec?: ClipCodec.Encoded
    readonly durationSeconds?: O.Option<number>
    readonly outPath: string
    readonly overwrite?: boolean
    readonly startSeconds: number
    readonly videoPath: string
  }
}

/**
 * Result returned after a clip has been committed.
 *
 * @see {@link ExtractClipResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractClipResult extends S.Opaque<ExtractClipResult, { readonly brand: unique symbol }>()(
  S.Struct({
    durationSeconds: S.Option(PositiveSeconds).pipe(
      S.withConstructorDefault(Effect.succeed(O.none<PositiveSeconds>())),
      S.annotateKey({ description: "Requested clip duration in seconds, when the request carried one." }),
      S.withDecodingDefaultKey(Effect.succeed(O.none<PositiveSeconds>()))
    ),
    fileSizeBytes: FileSizeBytes.pipe(S.annotateKey({ description: "Size of the committed clip file in bytes." })),
    outPath: S.String.pipe(S.annotateKey({ description: "Path to the committed clip file." })),
    startSeconds: NonNegativeSeconds.pipe(S.annotateKey({ description: "Requested clip start in seconds." })),
    videoPath: S.String.pipe(S.annotateKey({ description: "Resolved source video path the clip was cut from." }))
  }).pipe(
    $I.annotate("ExtractClipResult", {
      description: "Result returned after a clip has been committed."
    })
  )
) {}

export declare namespace ExtractClipResult {
  /**
   * {@link ExtractClipResult} as it is encoded.
   *
   * @see {@link ExtractClipResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly durationSeconds?: O.Option<number>
    readonly fileSizeBytes: number
    readonly outPath: string
    readonly startSeconds: number
    readonly videoPath: string
  }
}

/**
 * Request to render a palette-optimized GIF from a video window.
 *
 * @see {@link RenderGifRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RenderGifRequest extends S.Opaque<RenderGifRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    dither: GifDither.pipe(
      S.withConstructorDefault(Effect.succeed(GifDither.Enum.bayer)),
      S.annotateKey({ description: "paletteuse dithering mode; bayer adds bayer_scale=5." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(GifDither.Enum.bayer))
    ),
    durationSeconds: PositiveSeconds.pipe(
      S.annotateKey({ description: "GIF window duration in seconds passed as output-side -t." })
    ),
    fps: PositiveFrameRate.pipe(
      S.withConstructorDefault(Effect.succeed(10)),
      S.annotateKey({ description: "GIF frame rate applied by the fps video filter." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(10))
    ),
    outPath: S.String.pipe(S.annotateKey({ description: "Destination path for the rendered GIF." })),
    overwrite: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "Whether an existing GIF output may be overwritten." }),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    startSeconds: NonNegativeSeconds.pipe(
      S.annotateKey({ description: "GIF window start in seconds passed as an input-side -ss seek before -i." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Video file path to render the GIF from." })),
    width: VideoDimension.pipe(
      S.withConstructorDefault(Effect.succeed(640)),
      S.annotateKey({ description: "GIF pixel width; height follows the source aspect ratio." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(640))
    )
  }).pipe(
    $I.annotate("RenderGifRequest", {
      description: "Request to render a palette-optimized GIF from a video window."
    })
  )
) {
  /**
   * Decode a request from an unknown value, applying its defaults.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace RenderGifRequest {
  /**
   * {@link RenderGifRequest} as it is encoded.
   *
   * @see {@link RenderGifRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly dither?: GifDither.Encoded
    readonly durationSeconds: number
    readonly fps?: number
    readonly outPath: string
    readonly overwrite?: boolean
    readonly startSeconds: number
    readonly videoPath: string
    readonly width?: number
  }
}

/**
 * Result returned after a GIF has been committed.
 *
 * **Details**
 *
 * The driver surfaces `fileSizeBytes` and never silently re-encodes; callers
 * own any downscale-and-retry budget decisions.
 *
 * @see {@link RenderGifResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RenderGifResult extends S.Opaque<RenderGifResult, { readonly brand: unique symbol }>()(
  S.Struct({
    fileSizeBytes: FileSizeBytes.pipe(S.annotateKey({ description: "Size of the committed GIF file in bytes." })),
    outPath: S.String.pipe(S.annotateKey({ description: "Path to the committed GIF file." })),
    videoPath: S.String.pipe(S.annotateKey({ description: "Resolved source video path the GIF was rendered from." }))
  }).pipe(
    $I.annotate("RenderGifResult", {
      description: "Result returned after a GIF has been committed."
    })
  )
) {}

export declare namespace RenderGifResult {
  /**
   * {@link RenderGifResult} as it is encoded.
   *
   * @see {@link RenderGifResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileSizeBytes: number
    readonly outPath: string
    readonly videoPath: string
  }
}

/**
 * Request to render a tiled contact sheet spanning a whole video.
 *
 * **Details**
 *
 * Use a `.jpg` destination (the default recommendation) — JPEG keeps sheets
 * inside vision-judge payload budgets where PNG sheets have already failed.
 *
 * @see {@link RenderContactSheetRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RenderContactSheetRequest extends S.Opaque<RenderContactSheetRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: TileCount.pipe(
      S.withConstructorDefault(Effect.succeed(4)),
      S.annotateKey({ description: "Number of tile columns in the sheet grid." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(4))
    ),
    outPath: S.String.pipe(
      S.annotateKey({ description: "Destination path for the rendered sheet; prefer a .jpg extension." })
    ),
    overwrite: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "Whether an existing sheet output may be overwritten." }),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    quality: JpegQuality.pipe(
      S.withConstructorDefault(Effect.succeed(5)),
      S.annotateKey({ description: "JPEG quantizer passed as -q:v (1 best, 31 worst)." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(5))
    ),
    rows: TileCount.pipe(
      S.withConstructorDefault(Effect.succeed(4)),
      S.annotateKey({ description: "Number of tile rows in the sheet grid." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(4))
    ),
    tileWidth: VideoDimension.pipe(
      S.withConstructorDefault(Effect.succeed(320)),
      S.annotateKey({ description: "Pixel width of each tile; height follows the source aspect ratio." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(320))
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Video file path to render the contact sheet from." }))
  }).pipe(
    $I.annotate("RenderContactSheetRequest", {
      description: "Request to render a tiled contact sheet spanning a whole video."
    })
  )
) {
  /**
   * Decode a request from an unknown value, applying its defaults.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace RenderContactSheetRequest {
  /**
   * {@link RenderContactSheetRequest} as it is encoded.
   *
   * @see {@link RenderContactSheetRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly columns?: number
    readonly outPath: string
    readonly overwrite?: boolean
    readonly quality?: number
    readonly rows?: number
    readonly tileWidth?: number
    readonly videoPath: string
  }
}

/**
 * Result returned after a contact sheet has been committed.
 *
 * @see {@link RenderContactSheetResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RenderContactSheetResult extends S.Opaque<RenderContactSheetResult, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: TileCount.pipe(S.annotateKey({ description: "Number of tile columns in the committed sheet." })),
    fileSizeBytes: FileSizeBytes.pipe(S.annotateKey({ description: "Size of the committed sheet file in bytes." })),
    outPath: S.String.pipe(S.annotateKey({ description: "Path to the committed sheet file." })),
    rows: TileCount.pipe(S.annotateKey({ description: "Number of tile rows in the committed sheet." })),
    videoPath: S.String.pipe(S.annotateKey({ description: "Resolved source video path the sheet was rendered from." }))
  }).pipe(
    $I.annotate("RenderContactSheetResult", {
      description: "Result returned after a contact sheet has been committed."
    })
  )
) {}

export declare namespace RenderContactSheetResult {
  /**
   * {@link RenderContactSheetResult} as it is encoded.
   *
   * @see {@link RenderContactSheetResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly columns: number
    readonly fileSizeBytes: number
    readonly outPath: string
    readonly rows: number
    readonly videoPath: string
  }
}

/**
 * Request to remux a video with additional container metadata.
 *
 * **Details**
 *
 * Streams are copied (`-map 0 -c copy`); nothing is re-encoded. This is the
 * provenance channel for webm/mkv/mp4 artifacts where exiftool cannot write.
 *
 * @see {@link WriteContainerMetadataRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WriteContainerMetadataRequest extends S.Opaque<
  WriteContainerMetadataRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    metadata: S.Array(MetadataPair)
      .check(
        S.isMinLength(1, {
          title: "Write Container Metadata Non Empty",
          description: "Metadata remuxing requires at least one key/value pair."
        })
      )
      .pipe(S.annotateKey({ description: "Container metadata assignments applied during the remux." })),
    outPath: S.String.pipe(
      S.annotateKey({
        description: "Destination path for the remuxed video; mp4-family extensions add -movflags use_metadata_tags."
      })
    ),
    overwrite: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "Whether an existing remux output may be overwritten." }),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Video file path to remux with metadata." }))
  }).pipe(
    $I.annotate("WriteContainerMetadataRequest", {
      description: "Request to remux a video with additional container metadata."
    })
  )
) {
  /**
   * Decode a request from an unknown value, applying its defaults.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace WriteContainerMetadataRequest {
  /**
   * {@link WriteContainerMetadataRequest} as it is encoded.
   *
   * @see {@link WriteContainerMetadataRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly metadata: ReadonlyArray<MetadataPair.Encoded>
    readonly outPath: string
    readonly overwrite?: boolean
    readonly videoPath: string
  }
}

/**
 * Result returned after a metadata remux has been committed.
 *
 * @see {@link WriteContainerMetadataResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WriteContainerMetadataResult extends S.Opaque<
  WriteContainerMetadataResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileSizeBytes: FileSizeBytes.pipe(S.annotateKey({ description: "Size of the committed remuxed file in bytes." })),
    outPath: S.String.pipe(S.annotateKey({ description: "Path to the committed remuxed file." })),
    videoPath: S.String.pipe(S.annotateKey({ description: "Resolved source video path that was remuxed." }))
  }).pipe(
    $I.annotate("WriteContainerMetadataResult", {
      description: "Result returned after a metadata remux has been committed."
    })
  )
) {}

export declare namespace WriteContainerMetadataResult {
  /**
   * {@link WriteContainerMetadataResult} as it is encoded.
   *
   * @see {@link WriteContainerMetadataResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileSizeBytes: number
    readonly outPath: string
    readonly videoPath: string
  }
}

/**
 * Request to sample mean luma over a crop region of every frame.
 *
 * **Details**
 *
 * Backs sync-beacon detection: the capture pipeline flashes a corner region
 * and reads the per-frame luminance curve to align wall-clock and video time.
 *
 * @see {@link ProbeRegionLuminanceRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ProbeRegionLuminanceRequest extends S.Opaque<
  ProbeRegionLuminanceRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    height: VideoDimension.pipe(S.annotateKey({ description: "Crop region height in pixels." })),
    videoPath: S.String.pipe(S.annotateKey({ description: "Video file path to sample luma from." })),
    width: VideoDimension.pipe(S.annotateKey({ description: "Crop region width in pixels." })),
    x: PixelOffset.pipe(S.annotateKey({ description: "Crop region left offset in pixels." })),
    y: PixelOffset.pipe(S.annotateKey({ description: "Crop region top offset in pixels." }))
  }).pipe(
    $I.annotate("ProbeRegionLuminanceRequest", {
      description: "Request to sample mean luma over a crop region of every frame."
    })
  )
) {
  /**
   * Decode a request from an unknown value, applying its defaults.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace ProbeRegionLuminanceRequest {
  /**
   * {@link ProbeRegionLuminanceRequest} as it is encoded.
   *
   * @see {@link ProbeRegionLuminanceRequest} for the schema that decodes and checks this encoded input.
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

/**
 * Mean luma of one frame's crop region.
 *
 * @see {@link LuminanceSample.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class LuminanceSample extends S.Opaque<LuminanceSample, { readonly brand: unique symbol }>()(
  S.Struct({
    frameIndex: FrameIndex.pipe(
      S.annotateKey({ description: "Zero-based decoded frame index reported by the metadata filter." })
    ),
    meanLuma: LumaValue.pipe(S.annotateKey({ description: "signalstats YAVG mean luma of the cropped region." })),
    ptsTimeSeconds: NonNegativeSeconds.pipe(
      S.annotateKey({ description: "Presentation timestamp of the sampled frame in seconds." })
    )
  }).pipe(
    $I.annotate("LuminanceSample", {
      description: "Mean luma of one frame's crop region."
    })
  )
) {}

export declare namespace LuminanceSample {
  /**
   * {@link LuminanceSample} as it is encoded.
   *
   * @see {@link LuminanceSample} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly frameIndex: number
    readonly meanLuma: number
    readonly ptsTimeSeconds: number
  }
}

/**
 * Result returned after sampling region luminance across a video.
 *
 * @see {@link ProbeRegionLuminanceResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ProbeRegionLuminanceResult extends S.Opaque<
  ProbeRegionLuminanceResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    samples: S.Array(LuminanceSample).pipe(
      S.annotateKey({ description: "Per-frame mean luma samples in decode order." })
    ),
    videoPath: S.String.pipe(S.annotateKey({ description: "Resolved source video path that was sampled." }))
  }).pipe(
    $I.annotate("ProbeRegionLuminanceResult", {
      description: "Result returned after sampling region luminance across a video."
    })
  )
) {}

export declare namespace ProbeRegionLuminanceResult {
  /**
   * {@link ProbeRegionLuminanceResult} as it is encoded.
   *
   * @see {@link ProbeRegionLuminanceResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly samples: ReadonlyArray<LuminanceSample.Encoded>
    readonly videoPath: string
  }
}
