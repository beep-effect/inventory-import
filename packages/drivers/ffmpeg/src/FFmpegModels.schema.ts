/**
 * The models of the native FFmpeg driver: the checked numbers and names its requests are made of, its configuration, the
 * probe and extract-frames requests and results, the manifest an extraction writes and the events it emits.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/**
 * Positive finite frame extraction rate in frames per second.
 *
 * @see {@link PositiveFrameRate.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PositiveFrameRate = S.Finite.check(
  S.makeFilterGroup(
    [
      S.isFinite({
        title: "Positive Frame Rate Finite",
        description: "Frame extraction rates must be finite numbers."
      }),
      S.isGreaterThan(0, {
        title: "Positive Frame Rate Greater Than Zero",
        description: "Frame extraction rates must be greater than zero."
      })
    ],
    {
      title: "Positive Frame Rate",
      description: "Checks for positive finite frame extraction rates."
    }
  )
).pipe(
  $I.annotate("PositiveFrameRate", {
    description: "Positive finite frame extraction rate in frames per second."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type PositiveFrameRate = typeof PositiveFrameRate.Type

export declare namespace PositiveFrameRate {
  /**
   * {@link PositiveFrameRate} as it is encoded: the same number.
   *
   * @see {@link PositiveFrameRate} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Positive finite grace period, in milliseconds, before a stopped ffmpeg child is killed.
 *
 * @see {@link PositiveMilliseconds.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PositiveMilliseconds = S.Finite.check(
  S.isGreaterThan(0, {
    title: "Positive Milliseconds Greater Than Zero",
    description: "A kill grace period is a positive number of milliseconds."
  })
).pipe(
  $I.annotate("PositiveMilliseconds", {
    description: "Positive finite grace period, in milliseconds, before a stopped ffmpeg child is killed."
  })
)

export type PositiveMilliseconds = typeof PositiveMilliseconds.Type

export declare namespace PositiveMilliseconds {
  /**
   * {@link PositiveMilliseconds} as it is encoded.
   *
   * @see {@link PositiveMilliseconds} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Frame filename prefix that cannot escape the output directory.
 *
 * @see {@link SafeFramePrefix.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SafeFramePrefix = S.String.check(
  S.makeFilterGroup(
    [
      S.isMinLength(1, {
        title: "Safe Frame Prefix Non Empty",
        description: "Frame filename prefixes must not be empty."
      }),
      S.isPattern(/^[^/\\\0]+$/, {
        title: "Safe Frame Prefix Without Path Separators",
        description: "Frame filename prefixes must not contain path separators or NUL bytes."
      })
    ],
    {
      title: "Safe Frame Prefix",
      description: "Checks for frame prefixes that stay within the selected output directory."
    }
  )
).pipe(
  $I.annotate("SafeFramePrefix", {
    description: "Frame filename prefix that cannot escape the output directory."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type SafeFramePrefix = typeof SafeFramePrefix.Type

export declare namespace SafeFramePrefix {
  /**
   * {@link SafeFramePrefix} as it is encoded.
   *
   * @see {@link SafeFramePrefix} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * Non-negative finite duration measured in seconds.
 *
 * @see {@link NonNegativeSeconds.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const NonNegativeSeconds = S.Finite.check(
  S.isGreaterThanOrEqualTo(0, {
    title: "Non Negative Seconds Minimum",
    description: "Video durations must be zero or greater."
  })
).pipe(
  $I.annotate("NonNegativeSeconds", {
    description: "Non-negative finite duration measured in seconds."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type NonNegativeSeconds = typeof NonNegativeSeconds.Type

export declare namespace NonNegativeSeconds {
  /**
   * {@link NonNegativeSeconds} as it is encoded.
   *
   * @see {@link NonNegativeSeconds} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Zero-based non-negative integer frame index.
 *
 * @see {@link FrameIndex.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FrameIndex = S.Int.check(
  S.isGreaterThanOrEqualTo(0, {
    title: "Frame Index Minimum",
    description: "Generated frame indexes are zero-based non-negative integers."
  })
).pipe(
  $I.annotate("FrameIndex", {
    description: "Zero-based non-negative integer frame index."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type FrameIndex = typeof FrameIndex.Type

export declare namespace FrameIndex {
  /**
   * {@link FrameIndex} as it is encoded.
   *
   * @see {@link FrameIndex} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Non-negative integer frame count.
 *
 * @see {@link FrameCount.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FrameCount = S.Int.check(
  S.isGreaterThanOrEqualTo(0, {
    title: "Frame Count Minimum",
    description: "Frame counts are non-negative integers."
  })
).pipe(
  $I.annotate("FrameCount", {
    description: "Non-negative integer frame count."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type FrameCount = typeof FrameCount.Type

export declare namespace FrameCount {
  /**
   * {@link FrameCount} as it is encoded.
   *
   * @see {@link FrameCount} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Positive integer pixel dimension.
 *
 * @see {@link VideoDimension.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const VideoDimension = S.Int.check(
  S.isGreaterThanOrEqualTo(1, {
    title: "Video Dimension Minimum",
    description: "Video dimensions are positive integer pixel counts."
  })
).pipe(
  $I.annotate("VideoDimension", {
    description: "Positive integer pixel dimension."
  })
)

export type VideoDimension = typeof VideoDimension.Type

export declare namespace VideoDimension {
  /**
   * {@link VideoDimension} as it is encoded.
   *
   * @see {@link VideoDimension} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Progress percentage in the closed 0-100 range.
 *
 * @see {@link FFmpegProgressPercent.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FFmpegProgressPercent = S.Finite.check(
  S.makeFilterGroup(
    [
      S.isGreaterThanOrEqualTo(0, {
        title: "FFmpeg Progress Percent Minimum",
        description: "FFmpeg progress percentages must be zero or greater."
      }),
      S.isLessThanOrEqualTo(100, {
        title: "FFmpeg Progress Percent Maximum",
        description: "FFmpeg progress percentages must not exceed 100."
      })
    ],
    {
      title: "FFmpeg Progress Percent",
      description: "Checks for FFmpeg progress percentages in the closed 0-100 range."
    }
  )
).pipe(
  $I.annotate("FFmpegProgressPercent", {
    description: "Progress percentage in the closed 0-100 range."
  })
)

export type FFmpegProgressPercent = typeof FFmpegProgressPercent.Type

export declare namespace FFmpegProgressPercent {
  /**
   * {@link FFmpegProgressPercent} as it is encoded.
   *
   * @see {@link FFmpegProgressPercent} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Positive integer filename padding width used for generated frame numbers.
 *
 * @see {@link FrameFilenamePadding.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FrameFilenamePadding = S.Int.check(
  S.isGreaterThanOrEqualTo(1, {
    title: "Frame Filename Padding Minimum",
    description: "Frame filename padding widths must be positive integers."
  })
).pipe(
  $I.annotate("FrameFilenamePadding", {
    description: "Positive integer filename padding width used for generated frame numbers."
  })
)

export type FrameFilenamePadding = typeof FrameFilenamePadding.Type

export declare namespace FrameFilenamePadding {
  /**
   * {@link FrameFilenamePadding} as it is encoded.
   *
   * @see {@link FrameFilenamePadding} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Optional runtime path overrides for native FFmpeg binaries.
 *
 * @see {@link FFmpegConfigInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FFmpegConfigInput extends S.Opaque<FFmpegConfigInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ffmpegPath: S.String.pipe(
      S.withConstructorDefault(Effect.succeed("ffmpeg")),
      S.annotateKey({ description: "Executable path or command name used for ffmpeg." }),
      S.withDecodingDefaultTypeKey(Effect.succeed("ffmpeg"))
    ),
    ffprobePath: S.String.pipe(
      S.withConstructorDefault(Effect.succeed("ffprobe")),
      S.annotateKey({ description: "Executable path or command name used for ffprobe." }),
      S.withDecodingDefaultTypeKey(Effect.succeed("ffprobe"))
    ),
    forceKillAfterMillis: PositiveMilliseconds.pipe(
      S.withConstructorDefault(Effect.succeed(2000)),
      S.annotateKey({ description: "Timeout in milliseconds before an interrupted native process is force-killed." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(2000))
    )
  }).pipe(
    $I.annotate("FFmpegConfigInput", {
      description: "Optional runtime path overrides for native FFmpeg binaries."
    })
  )
) {}

export declare namespace FFmpegConfigInput {
  /**
   * {@link FFmpegConfigInput} as it is encoded.
   *
   * @see {@link FFmpegConfigInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly ffmpegPath?: string
    readonly ffprobePath?: string
    readonly forceKillAfterMillis?: number
  }
}

/**
 * Resolved runtime configuration for native FFmpeg command execution.
 *
 * @see {@link FFmpegConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FFmpegConfig extends S.Opaque<FFmpegConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    ffmpegPath: S.String.pipe(
      S.annotateKey({ description: "Resolved executable path or command name used for ffmpeg." })
    ),
    ffprobePath: S.String.pipe(
      S.annotateKey({ description: "Resolved executable path or command name used for ffprobe." })
    ),
    forceKillAfterMillis: PositiveMilliseconds.pipe(
      S.annotateKey({
        description: "Resolved timeout in milliseconds before an interrupted native process is force-killed."
      })
    )
  }).pipe(
    $I.annotate("FFmpegConfig", {
      description: "Resolved runtime configuration for native FFmpeg command execution."
    })
  )
) {}

export declare namespace FFmpegConfig {
  /**
   * {@link FFmpegConfig} as it is encoded.
   *
   * @see {@link FFmpegConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly ffmpegPath: string
    readonly ffprobePath: string
    readonly forceKillAfterMillis: number
  }
}

/**
 * Request to probe a video's first video stream.
 *
 * @see {@link ProbeVideoRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ProbeVideoRequest extends S.Opaque<ProbeVideoRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    videoPath: S.String.pipe(S.annotateKey({ description: "Video file path to inspect with ffprobe." }))
  }).pipe(
    $I.annotate("ProbeVideoRequest", {
      description: "Request to probe a video's first video stream."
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

export declare namespace ProbeVideoRequest {
  /**
   * {@link ProbeVideoRequest} as it is encoded.
   *
   * @see {@link ProbeVideoRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly videoPath: string
  }
}

/**
 * Video metadata extracted from the first ffprobe video stream.
 *
 * @see {@link VideoProbe.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class VideoProbe extends S.Opaque<VideoProbe, { readonly brand: unique symbol }>()(
  S.Struct({
    videoPath: S.String.pipe(S.annotateKey({ description: "Resolved video file path that was probed." })),
    durationSeconds: S.OptionFromOptionalKey(NonNegativeSeconds).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Detected non-negative duration in seconds, when ffprobe reported one." })
    ),
    fps: S.OptionFromOptionalKey(PositiveFrameRate).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Detected positive frame rate, when ffprobe reported one." })
    ),
    frameCount: S.OptionFromOptionalKey(FrameCount).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Detected non-negative frame count, when ffprobe reported one." })
    ),
    height: S.OptionFromOptionalKey(VideoDimension).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Detected positive video height in pixels, when ffprobe reported one." })
    ),
    rFrameRate: S.OptionFromOptionalKey(PositiveFrameRate).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Detected real base frame rate (ffprobe r_frame_rate), when ffprobe reported one." })
    ),
    startTimeSeconds: S.OptionFromOptionalKey(S.Finite).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Detected stream or container start time in seconds, when ffprobe reported one." })
    ),
    width: S.OptionFromOptionalKey(VideoDimension).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Detected positive video width in pixels, when ffprobe reported one." })
    )
  }).pipe(
    $I.annotate("VideoProbe", {
      description: "Video metadata extracted from the first ffprobe video stream."
    })
  )
) {}

export declare namespace VideoProbe {
  /**
   * {@link VideoProbe} as it is encoded.
   *
   * @see {@link VideoProbe} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly videoPath: string
    readonly durationSeconds?: number
    readonly fps?: number
    readonly frameCount?: number
    readonly height?: number
    readonly rFrameRate?: number
    readonly startTimeSeconds?: number
    readonly width?: number
  }
}

/**
 * The fields every frame-extraction request shares: the source video, where frames and the manifest go, the frame
 * prefix, and whether earlier outputs may be overwritten.
 *
 * **Details**
 *
 * Spread the fields into a request struct beside the fields that say which frames to take.
 *
 * **Example** (Composing a frame-extraction request)
 *
 * ```ts
 * import { FrameExtractionRequestFields, PositiveFrameRate } from "@beep/ffmpeg/FFmpegModels"
 * import * as S from "effect/Schema"
 *
 * const Request = S.Struct({ ...FrameExtractionRequestFields, fps: PositiveFrameRate })
 * "videoPath" in Request.fields // => true
 * ```
 *
 * @category models
 */
export const FrameExtractionRequestFields = {
  manifestPath: S.Option(S.String).pipe(
    S.withConstructorDefault(Effect.succeed(O.none<string>())),
    S.annotateKey({ description: "Optional manifest path; defaults inside the output directory when absent." }),
    S.withDecodingDefaultKey(Effect.succeed(O.none<string>()))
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
  videoPath: S.String.pipe(S.annotateKey({ description: "Video file path to extract frames from." }))
}

/**
 * Request to extract PNG frames from a video at a fixed frame rate.
 *
 * @see {@link ExtractFramesRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFramesRequest extends S.Opaque<ExtractFramesRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    fps: PositiveFrameRate.pipe(S.annotateKey({ description: "Positive frame extraction rate in frames per second." })),
    ...FrameExtractionRequestFields
  }).pipe(
    $I.annotate("ExtractFramesRequest", {
      description: "Request to extract PNG frames from a video at a fixed frame rate."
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

export declare namespace ExtractFramesRequest {
  /**
   * {@link ExtractFramesRequest} as it is encoded.
   *
   * @see {@link ExtractFramesRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fps: number
    readonly manifestPath?: O.Option<string>
    readonly outDir: string
    readonly overwrite?: boolean
    readonly prefix?: O.Option<string>
    readonly videoPath: string
  }
}

/**
 * A PNG frame written by an extract-frames run.
 *
 * @see {@link ExtractedFrame.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractedFrame extends S.Opaque<ExtractedFrame, { readonly brand: unique symbol }>()(
  S.Struct({
    fileName: S.String.pipe(S.annotateKey({ description: "Generated PNG file name for the extracted frame." })),
    index: FrameIndex.pipe(S.annotateKey({ description: "Zero-based frame index in the committed output order." })),
    path: S.String.pipe(S.annotateKey({ description: "Absolute or caller-visible path to the committed PNG frame." })),
    relativePath: S.String.pipe(S.annotateKey({ description: "Frame path relative to the output directory." }))
  }).pipe(
    $I.annotate("ExtractedFrame", {
      description: "A PNG frame written by an extract-frames run."
    })
  )
) {}

export declare namespace ExtractedFrame {
  /**
   * {@link ExtractedFrame} as it is encoded.
   *
   * @see {@link ExtractedFrame} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileName: string
    readonly index: number
    readonly path: string
    readonly relativePath: string
  }
}

/**
 * Options recorded in an extract-frames manifest.
 *
 * @see {@link ExtractFramesManifestOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFramesManifestOptions extends S.Opaque<
  ExtractFramesManifestOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fps: PositiveFrameRate.pipe(S.annotateKey({ description: "Frame extraction rate recorded in the manifest." })),
    overwrite: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the extraction run allowed overwriting outputs." })
    ),
    prefix: SafeFramePrefix.pipe(S.annotateKey({ description: "Safe filename prefix used for generated PNG frames." }))
  }).pipe(
    $I.annotate("ExtractFramesManifestOptions", {
      description: "Options recorded in an extract-frames manifest."
    })
  )
) {}

export declare namespace ExtractFramesManifestOptions {
  /**
   * {@link ExtractFramesManifestOptions} as it is encoded.
   *
   * @see {@link ExtractFramesManifestOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fps: number
    readonly overwrite: boolean
    readonly prefix: string
  }
}

/**
 * Summary recorded in an extract-frames manifest.
 *
 * @see {@link ExtractFramesManifestSummary.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFramesManifestSummary extends S.Opaque<
  ExtractFramesManifestSummary,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    frameCount: FrameCount.pipe(S.annotateKey({ description: "Number of committed frame records in the manifest." }))
  }).pipe(
    $I.annotate("ExtractFramesManifestSummary", {
      description: "Summary recorded in an extract-frames manifest."
    })
  )
) {}

export declare namespace ExtractFramesManifestSummary {
  /**
   * {@link ExtractFramesManifestSummary} as it is encoded.
   *
   * @see {@link ExtractFramesManifestSummary} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly frameCount: number
  }
}

/**
 * The fields every frame-extraction manifest shares: where it was written, the committed frames' directory, the
 * probe taken before extraction, the source video and the frame counts.
 *
 * **Details**
 *
 * Spread the fields into a manifest struct beside its frames, its options and its schema version.
 *
 * @category models
 */
export const FrameManifestFields = {
  manifestPath: S.String.pipe(S.annotateKey({ description: "Path where this manifest was written." })),
  outputDirectory: S.String.pipe(S.annotateKey({ description: "Directory containing the committed frame files." })),
  probe: VideoProbe.pipe(S.annotateKey({ description: "Video metadata observed before extraction." })),
  sourceVideo: S.String.pipe(S.annotateKey({ description: "Resolved source video path used for extraction." })),
  summary: ExtractFramesManifestSummary.pipe(
    S.annotateKey({ description: "Aggregate frame counts for the extraction run." })
  )
}

/**
 * The fields every frame-extraction result shares: how many frames were committed, where, and from which video.
 *
 * **Details**
 *
 * Spread the fields into a result struct beside its frame records and its manifest path.
 *
 * @category models
 */
export const FrameExtractionResultFields = {
  frameCount: FrameCount.pipe(S.annotateKey({ description: "Number of committed PNG frames." })),
  outDir: S.String.pipe(S.annotateKey({ description: "Directory containing the committed outputs." })),
  videoPath: S.String.pipe(S.annotateKey({ description: "Resolved source video path used for extraction." }))
}

/**
 * JSON manifest written by a successful extract-frames run.
 *
 * @see {@link ExtractFramesManifest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFramesManifest extends S.Opaque<ExtractFramesManifest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FrameManifestFields,
    frames: S.Array(ExtractedFrame).pipe(S.annotateKey({ description: "Committed extracted frame records." })),
    options: ExtractFramesManifestOptions.pipe(
      S.annotateKey({ description: "Extraction options recorded for reproducibility." })
    ),
    // literal-case: the manifest format's version, written into the JSON file as it reads
    schemaVersion: S.tag("beep.ffmpeg.extract-frames.v1").pipe(
      S.annotateKey({ description: "Manifest schema version literal." })
    )
  }).pipe(
    $I.annotate("ExtractFramesManifest", {
      description: "JSON manifest written by a successful extract-frames run."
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

export declare namespace ExtractFramesManifest {
  /**
   * {@link ExtractFramesManifest} as it is encoded.
   *
   * @see {@link ExtractFramesManifest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly frames: ReadonlyArray<ExtractedFrame.Encoded>
    readonly manifestPath: string
    readonly options: ExtractFramesManifestOptions.Encoded
    readonly outputDirectory: string
    readonly probe: VideoProbe.Encoded
    readonly schemaVersion: "beep.ffmpeg.extract-frames.v1"
    readonly sourceVideo: string
    readonly summary: ExtractFramesManifestSummary.Encoded
  }
}

/**
 * Result returned after frames and manifest have been committed.
 *
 * @see {@link ExtractFramesResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractFramesResult extends S.Opaque<ExtractFramesResult, { readonly brand: unique symbol }>()(
  S.Struct({
    ...FrameExtractionResultFields,
    frames: S.Array(ExtractedFrame).pipe(S.annotateKey({ description: "Committed extracted frame records." })),
    manifestPath: S.String.pipe(S.annotateKey({ description: "Path to the committed extract-frames manifest." }))
  }).pipe(
    $I.annotate("ExtractFramesResult", {
      description: "Result returned after frames and manifest have been committed."
    })
  )
) {}

export declare namespace ExtractFramesResult {
  /**
   * {@link ExtractFramesResult} as it is encoded.
   *
   * @see {@link ExtractFramesResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly frameCount: number
    readonly frames: ReadonlyArray<ExtractedFrame.Encoded>
    readonly manifestPath: string
    readonly outDir: string
    readonly videoPath: string
  }
}

/**
 * Event emitted before the ffmpeg extraction process starts.
 *
 * @see {@link FFmpegStartedEvent.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FFmpegStartedEvent extends S.Opaque<FFmpegStartedEvent, { readonly brand: unique symbol }>()(
  S.Struct({
    args: S.Array(S.String).pipe(S.annotateKey({ description: "Arguments passed to the native ffmpeg command." })),
    command: S.String.pipe(S.annotateKey({ description: "Native ffmpeg executable path or command name." })),
    kind: S.tag("Started").pipe(S.annotateKey({ description: "Discriminator for extraction start events." })),
    outDir: S.String.pipe(S.annotateKey({ description: "Output directory selected for frame extraction." })),
    videoPath: S.String.pipe(S.annotateKey({ description: "Resolved source video path used for extraction." }))
  }).pipe(
    $I.annotate("FFmpegStartedEvent", {
      description: "Event emitted before the ffmpeg extraction process starts."
    })
  )
) {}

export declare namespace FFmpegStartedEvent {
  /**
   * {@link FFmpegStartedEvent} as it is encoded.
   *
   * @see {@link FFmpegStartedEvent} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly args: ReadonlyArray<string>
    readonly command: string
    readonly kind: "Started"
    readonly outDir: string
    readonly videoPath: string
  }
}

/**
 * Event emitted when ffmpeg reports extraction progress.
 *
 * @see {@link FFmpegProgressEvent.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FFmpegProgressEvent extends S.Opaque<FFmpegProgressEvent, { readonly brand: unique symbol }>()(
  S.Struct({
    frameCount: FrameCount.pipe(S.annotateKey({ description: "Frame count reported by ffmpeg progress output." })),
    kind: S.tag("Progress").pipe(S.annotateKey({ description: "Discriminator for extraction progress events." })),
    outTimeSeconds: S.OptionFromOptionalKey(NonNegativeSeconds).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Output timestamp in seconds, when ffmpeg reported one." })
    ),
    percent: FFmpegProgressPercent.pipe(
      S.annotateKey({ description: "Progress percentage clamped into the closed 0-100 range." })
    ),
    progress: S.String.pipe(S.annotateKey({ description: "Raw ffmpeg progress marker for this block." })),
    speed: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Raw ffmpeg speed text, when ffmpeg reported one." })
    )
  }).pipe(
    $I.annotate("FFmpegProgressEvent", {
      description: "Event emitted when ffmpeg reports extraction progress."
    })
  )
) {}

export declare namespace FFmpegProgressEvent {
  /**
   * {@link FFmpegProgressEvent} as it is encoded.
   *
   * @see {@link FFmpegProgressEvent} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly frameCount: number
    readonly kind: "Progress"
    readonly outTimeSeconds?: number
    readonly percent: number
    readonly progress: string
    readonly speed?: string
  }
}

/**
 * Event emitted after frames and manifest are committed.
 *
 * @see {@link FFmpegCompletedEvent.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FFmpegCompletedEvent extends S.Opaque<FFmpegCompletedEvent, { readonly brand: unique symbol }>()(
  S.Struct({
    frameCount: FrameCount.pipe(S.annotateKey({ description: "Number of committed PNG frames." })),
    kind: S.tag("Completed").pipe(S.annotateKey({ description: "Discriminator for extraction completion events." })),
    manifestPath: S.String.pipe(S.annotateKey({ description: "Path to the committed extract-frames manifest." })),
    outDir: S.String.pipe(S.annotateKey({ description: "Directory containing committed outputs." }))
  }).pipe(
    $I.annotate("FFmpegCompletedEvent", {
      description: "Event emitted after frames and manifest are committed."
    })
  )
) {}

export declare namespace FFmpegCompletedEvent {
  /**
   * {@link FFmpegCompletedEvent} as it is encoded.
   *
   * @see {@link FFmpegCompletedEvent} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly frameCount: number
    readonly kind: "Completed"
    readonly manifestPath: string
    readonly outDir: string
  }
}

/**
 * Structured events emitted by extract-frames.
 *
 * @see {@link FFmpegEvent.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FFmpegEvent = S.Union([FFmpegStartedEvent, FFmpegProgressEvent, FFmpegCompletedEvent]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("FFmpegEvent", {
    description: "Structured events emitted by extract-frames."
  })
)

export type FFmpegEvent = typeof FFmpegEvent.Type

export declare namespace FFmpegEvent {
  /**
   * {@link FFmpegEvent} as it is encoded.
   *
   * @see {@link FFmpegEvent} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = FFmpegStartedEvent.Encoded | FFmpegProgressEvent.Encoded | FFmpegCompletedEvent.Encoded
}
