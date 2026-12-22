/**
 * The public models of the native ExifTool driver: its settings, its requests and results, the tag assignments it
 * writes and the QA provenance it embeds, with the decoders a caller reads unknown input through.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/**
 * Positive finite timeout value in milliseconds.
 *
 * **Example** (Check a timeout)
 *
 * ```ts
 * import { PositiveMilliseconds } from "@beep/exiftool/ExiftoolModels"
 *
 * PositiveMilliseconds.is(2000) // => true
 * PositiveMilliseconds.is(0) // => false
 * ```
 *
 * @see {@link PositiveMilliseconds.Encoded} for the positive milliseconds supplied as a number
 * @category models
 */
export const PositiveMilliseconds = S.Finite.check(
  S.makeFilterGroup(
    [
      S.isFinite({
        title: "Positive Milliseconds Finite",
        description: "Timeout milliseconds must be finite numbers."
      }),
      S.isGreaterThan(0, {
        title: "Positive Milliseconds Greater Than Zero",
        description: "Timeout milliseconds must be greater than zero."
      })
    ],
    {
      title: "Positive Milliseconds",
      description: "Checks for positive finite timeout milliseconds."
    }
  )
).pipe(
  $I.annotate("PositiveMilliseconds", { description: "Positive finite timeout value in milliseconds." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type PositiveMilliseconds = typeof PositiveMilliseconds.Type

export declare namespace PositiveMilliseconds {
  /**
   * {@link PositiveMilliseconds} as it is encoded.
   *
   * @see {@link PositiveMilliseconds} for the schema that checks the positive milliseconds supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Non-negative epoch timestamp measured in milliseconds.
 *
 * **Example** (Read a capture instant)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { EpochMilliseconds } from "@beep/exiftool/ExiftoolModels"
 *
 * O.isSome(EpochMilliseconds.decodeOption(1753900000000)) // => true
 * O.isNone(EpochMilliseconds.decodeOption(-1)) // => true
 * ```
 *
 * @see {@link EpochMilliseconds.Encoded} for the epoch milliseconds supplied as a number
 * @category models
 */
export const EpochMilliseconds = S.Finite.check(
  S.isGreaterThanOrEqualTo(0, {
    title: "Epoch Milliseconds Minimum",
    description: "Epoch millisecond timestamps must be zero or greater."
  })
).pipe(
  $I.annotate("EpochMilliseconds", { description: "Non-negative epoch timestamp measured in milliseconds." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

export type EpochMilliseconds = typeof EpochMilliseconds.Type

export declare namespace EpochMilliseconds {
  /**
   * {@link EpochMilliseconds} as it is encoded.
   *
   * @see {@link EpochMilliseconds} for the schema that checks the epoch milliseconds supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Non-negative integer count of tag assignments.
 *
 * **Example** (Count tags)
 *
 * ```ts
 * import { TagCount } from "@beep/exiftool/ExiftoolModels"
 *
 * TagCount.make(3) // => 3
 * ```
 *
 * @see {@link TagCount.Encoded} for the tag count supplied as a number
 * @category models
 */
export const TagCount = S.Int.check(
  S.isGreaterThanOrEqualTo(0, {
    title: "Tag Count Minimum",
    description: "Tag counts are non-negative integers."
  })
).pipe($I.annotate("TagCount", { description: "Non-negative integer count of tag assignments." }))

export type TagCount = typeof TagCount.Type

export declare namespace TagCount {
  /**
   * {@link TagCount} as it is encoded.
   *
   * @see {@link TagCount} for the schema that checks the tag count supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * ExifTool tag name restricted to group-qualified identifier characters.
 *
 * **Details**
 *
 * Tag assignments are rendered as one `-TAG=VALUE` argv entry, so a tag name that held a space, `=` or `<` could
 * smuggle extra command-line arguments; the name is held to group-qualified identifier characters.
 *
 * **Example** (Refuse a tag name that could smuggle an argument)
 *
 * ```ts
 * import { SafeTagName } from "@beep/exiftool/ExiftoolModels"
 *
 * SafeTagName.is("XMP-beepQA:sessionId") // => true
 * SafeTagName.is("tag=value") // => false
 * ```
 *
 * @see {@link SafeTagName.Encoded} for the safe tag name supplied as a string
 * @see {@link TagAssignment} for how the tag name is paired with its value
 * @category models
 */
export const SafeTagName = S.String.check(
  S.makeFilterGroup(
    [
      S.isMinLength(1, {
        title: "Safe Tag Name Non Empty",
        description: "ExifTool tag names must not be empty."
      }),
      S.isPattern(/^[A-Za-z0-9:_-]+$/, {
        title: "Safe Tag Name Characters",
        description: "ExifTool tag names may only use group-qualified identifier characters."
      })
    ],
    {
      title: "Safe Tag Name",
      description: "Checks for tag names that stay a single -TAG=VALUE argv entry."
    }
  )
).pipe(
  $I.annotate("SafeTagName", {
    description: "ExifTool tag name restricted to group-qualified identifier characters."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type SafeTagName = typeof SafeTagName.Type

export declare namespace SafeTagName {
  /**
   * {@link SafeTagName} as it is encoded.
   *
   * @see {@link SafeTagName} for the schema that checks the safe tag name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * File extensions the native ExifTool binary can write metadata into.
 *
 * **Details**
 *
 * WebM and Matroska containers are read-only for exiftool; their provenance goes through `FFmpeg.writeContainerMetadata`
 * in `@beep/ffmpeg` instead.
 *
 * **Example** (Check a writable extension)
 *
 * ```ts
 * import { ExiftoolWritableExtension } from "@beep/exiftool/ExiftoolModels"
 *
 * ExiftoolWritableExtension.is("png") // => true
 * ExiftoolWritableExtension.is("webm") // => false
 * ```
 *
 * @see {@link ExiftoolWritableExtension.Encoded} for the input alternatives including `"png"` and `"jpg"`
 * @category models
 */
// literal-case: file endings, which must equal the extension of the file exiftool writes
export const ExiftoolWritableExtension = LiteralKit(["png", "jpg", "jpeg", "gif", "webp"]).pipe(
  $I.annotate("ExiftoolWritableExtension", {
    description: "File extensions the native ExifTool binary can write metadata into."
  })
)

export type ExiftoolWritableExtension = typeof ExiftoolWritableExtension.Type

export declare namespace ExiftoolWritableExtension {
  /**
   * {@link ExiftoolWritableExtension} as it is encoded.
   *
   * @see {@link ExiftoolWritableExtension} for the schema that distinguishes the cases including `"png"` and `"jpg"`
   * @category models
   */
  export type Encoded = "png" | "jpg" | "jpeg" | "gif" | "webp"
}

/**
 * Optional runtime path overrides for the native ExifTool binary.
 *
 * **Example** (Take the defaults)
 *
 * ```ts
 * import { ExiftoolConfigInput } from "@beep/exiftool/ExiftoolModels"
 *
 * ExiftoolConfigInput.make({}).exiftoolPath // => "exiftool"
 * ExiftoolConfigInput.make({}).forceKillAfterMillis // => 2000
 * ```
 *
 * @see {@link ExiftoolConfigInput.Encoded} for the `exiftoolPath` and `forceKillAfterMillis` fields
 * @see {@link ExiftoolConfig} for the settings after defaults are applied
 * @category models
 */
export class ExiftoolConfigInput extends S.Opaque<ExiftoolConfigInput, { readonly brand: unique symbol }>()(
  S.Struct({
    exiftoolPath: S.String.pipe(
      S.annotateKey({ description: "Executable path or command name used for exiftool." }),
      S.withConstructorDefault(Effect.succeed("exiftool")),
      S.withDecodingDefaultTypeKey(Effect.succeed("exiftool"))
    ),
    forceKillAfterMillis: PositiveMilliseconds.pipe(
      S.annotateKey({
        description: "Timeout in milliseconds before an interrupted native process is force-killed."
      }),
      S.withConstructorDefault(Effect.succeed(2000)),
      S.withDecodingDefaultTypeKey(Effect.succeed(2000))
    )
  }).pipe(
    $I.annotate("ExiftoolConfigInput", {
      description: "Optional runtime path overrides for the native ExifTool binary."
    })
  )
) {}

export declare namespace ExiftoolConfigInput {
  /**
   * {@link ExiftoolConfigInput} as it is encoded: the overrides a caller may leave out.
   *
   * @see {@link ExiftoolConfigInput} for the schema that checks the `exiftoolPath` and `forceKillAfterMillis` fields
   * @category models
   */
  export interface Encoded {
    readonly exiftoolPath?: string
    readonly forceKillAfterMillis?: number
  }
}

/**
 * Resolved runtime configuration for native ExifTool command execution.
 *
 * **Example** (Resolve a configuration)
 *
 * ```ts
 * import { ExiftoolConfig } from "@beep/exiftool/ExiftoolModels"
 *
 * ExiftoolConfig.make({ exiftoolPath: "/usr/bin/exiftool", forceKillAfterMillis: 500 }).exiftoolPath
 * // => "/usr/bin/exiftool"
 * ```
 *
 * @see {@link ExiftoolConfig.Encoded} for the `exiftoolPath` and `forceKillAfterMillis` fields
 * @see {@link ExiftoolConfigInput} for the overrides accepted before resolving defaults
 * @category models
 */
export class ExiftoolConfig extends S.Opaque<ExiftoolConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    exiftoolPath: S.String.pipe(
      S.annotateKey({ description: "Resolved executable path or command name used for exiftool." })
    ),
    forceKillAfterMillis: PositiveMilliseconds.pipe(
      S.annotateKey({
        description: "Resolved timeout in milliseconds before an interrupted native process is force-killed."
      })
    )
  }).pipe(
    $I.annotate("ExiftoolConfig", {
      description: "Resolved runtime configuration for native ExifTool command execution."
    })
  )
) {}

export declare namespace ExiftoolConfig {
  /**
   * {@link ExiftoolConfig} as it is encoded.
   *
   * @see {@link ExiftoolConfig} for the schema that checks the `exiftoolPath` and `forceKillAfterMillis` fields
   * @category models
   */
  export interface Encoded {
    readonly exiftoolPath: string
    readonly forceKillAfterMillis: number
  }
}

/**
 * Cleaned metadata projections over one raw exiftool JSON record.
 *
 * **Details**
 *
 * The common fields are Option-modeled projections over the group-prefixed `-j -G1` output; the untouched record
 * stays in `raw`, so no tag is lost.
 *
 * **Example** (Make cleaned metadata)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { ExifMetadata } from "@beep/exiftool/ExiftoolModels"
 *
 * const metadata = ExifMetadata.make({ fileType: O.some("PNG"), raw: { "File:FileType": "PNG" } })
 * O.isNone(metadata.imageWidth) // => true
 * ```
 *
 * @see {@link ExifMetadata.Encoded} for fields such as `createDate` and `dateTimeOriginal`
 * @category models
 */
export class ExifMetadata extends S.Opaque<ExifMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    createDate: S.String.pipe(
      S.annotateKey({ description: "CreateDate tag text, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    dateTimeOriginal: S.String.pipe(
      S.annotateKey({ description: "DateTimeOriginal tag text, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fileName: S.String.pipe(
      S.annotateKey({ description: "File name reported by exiftool, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fileSize: S.String.pipe(
      S.annotateKey({ description: "Human-readable file size text, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fileType: S.String.pipe(
      S.annotateKey({ description: "Detected file type name, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    gpsAltitude: S.Finite.pipe(
      S.annotateKey({ description: "Numeric GPS altitude, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    gpsLatitude: S.Finite.pipe(
      S.annotateKey({ description: "Numeric GPS latitude in decimal degrees, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    gpsLongitude: S.Finite.pipe(
      S.annotateKey({ description: "Numeric GPS longitude in decimal degrees, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    imageHeight: S.Finite.pipe(
      S.annotateKey({ description: "Numeric image height in pixels, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    imageWidth: S.Finite.pipe(
      S.annotateKey({ description: "Numeric image width in pixels, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    make: S.String.pipe(
      S.annotateKey({ description: "Camera make text, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    mimeType: S.String.pipe(
      S.annotateKey({ description: "Detected MIME type, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    model: S.String.pipe(
      S.annotateKey({ description: "Camera model text, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    modifyDate: S.String.pipe(
      S.annotateKey({ description: "ModifyDate tag text, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    orientation: S.Union([S.Finite, S.String]).pipe(
      S.annotateKey({ description: "Orientation value as number or text, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    raw: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "Untouched group-prefixed exiftool JSON record; nothing is lost here." })
    ),
    software: S.String.pipe(
      S.annotateKey({ description: "Producing software text, when the file reported one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("ExifMetadata", { description: "Cleaned metadata projections over one raw exiftool JSON record." })
  )
) {
  /**
   * Encode cleaned metadata into its encoded shape, each absent field left out.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ExifMetadata {
  /**
   * {@link ExifMetadata} as it is encoded.
   *
   * @see {@link ExifMetadata} for the schema that checks fields such as `createDate` and `dateTimeOriginal`
   * @category models
   */
  export interface Encoded {
    readonly createDate?: string
    readonly dateTimeOriginal?: string
    readonly fileName?: string
    readonly fileSize?: string
    readonly fileType?: string
    readonly gpsAltitude?: number
    readonly gpsLatitude?: number
    readonly gpsLongitude?: number
    readonly imageHeight?: number
    readonly imageWidth?: number
    readonly make?: string
    readonly mimeType?: string
    readonly model?: string
    readonly modifyDate?: string
    readonly orientation?: number | string
    readonly raw: { readonly [x: string]: unknown }
    readonly software?: string
  }
}

/**
 * Request to read tags from a file with exiftool.
 *
 * **Example** (Read with text values)
 *
 * ```ts
 * import { ReadTagsRequest } from "@beep/exiftool/ExiftoolModels"
 *
 * ReadTagsRequest.make({ filePath: "./frame.png" }).numeric // => false
 * ```
 *
 * @see {@link ReadTagsRequest.Encoded} for the `filePath` and `numeric` fields
 * @category models
 */
export class ReadTagsRequest extends S.Opaque<ReadTagsRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    filePath: S.String.pipe(S.annotateKey({ description: "File path to inspect with exiftool." })),
    numeric: S.Boolean.pipe(
      S.annotateKey({ description: "Whether to request numeric tag values via exiftool's -n flag." }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).pipe($I.annotate("ReadTagsRequest", { description: "Request to read tags from a file with exiftool." }))
) {
  /**
   * Decode a read-tags request from an unknown value.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace ReadTagsRequest {
  /**
   * {@link ReadTagsRequest} as it is encoded.
   *
   * @see {@link ReadTagsRequest} for the schema that checks the `filePath` and `numeric` fields
   * @category models
   */
  export interface Encoded {
    readonly filePath: string
    readonly numeric?: boolean
  }
}

/**
 * Result of reading tags from a file with exiftool.
 *
 * **Example** (Make a read-tags result)
 *
 * ```ts
 * import { ExifMetadata, ReadTagsResult } from "@beep/exiftool/ExiftoolModels"
 *
 * ReadTagsResult.make({ filePath: "/frames/frame.png", metadata: ExifMetadata.make({ raw: {} }) }).filePath
 * // => "/frames/frame.png"
 * ```
 *
 * @see {@link ReadTagsResult.Encoded} for the `filePath` and `metadata` fields
 * @category models
 */
export class ReadTagsResult extends S.Opaque<ReadTagsResult, { readonly brand: unique symbol }>()(
  S.Struct({
    filePath: S.String.pipe(S.annotateKey({ description: "Resolved file path that was inspected." })),
    metadata: S.Opaque<ExifMetadata>()(
      ExifMetadata.annotateKey({ description: "Cleaned metadata extracted from the exiftool JSON output." })
    )
  }).pipe($I.annotate("ReadTagsResult", { description: "Result of reading tags from a file with exiftool." }))
) {}

export declare namespace ReadTagsResult {
  /**
   * {@link ReadTagsResult} as it is encoded.
   *
   * @see {@link ReadTagsResult} for the schema that checks the `filePath` and `metadata` fields
   * @category models
   */
  export interface Encoded {
    readonly filePath: string
    readonly metadata: ExifMetadata.Encoded
  }
}

/**
 * A single -TAG=VALUE exiftool tag assignment.
 *
 * **Example** (Assign a session tag)
 *
 * ```ts
 * import { TagAssignment } from "@beep/exiftool/ExiftoolModels"
 *
 * TagAssignment.make({ tagName: "XMP-beepQA:sessionId", value: "qa-round-1" }).value // => "qa-round-1"
 * ```
 *
 * @see {@link TagAssignment.Encoded} for the `tagName` and `value` fields
 * @see {@link SafeTagName} for the constraints on the tag name in an argument
 * @category models
 */
export class TagAssignment extends S.Opaque<TagAssignment, { readonly brand: unique symbol }>()(
  S.Struct({
    tagName: SafeTagName.pipe(
      S.annotateKey({ description: "Injection-safe, optionally group-qualified exiftool tag name." })
    ),
    value: S.String.pipe(
      S.annotateKey({ description: "Tag value text passed inside the single -TAG=VALUE argv entry." })
    )
  }).pipe($I.annotate("TagAssignment", { description: "A single -TAG=VALUE exiftool tag assignment." }))
) {}

export declare namespace TagAssignment {
  /**
   * {@link TagAssignment} as it is encoded.
   *
   * @see {@link TagAssignment} for the schema that checks the `tagName` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly tagName: string
    readonly value: string
  }
}

/**
 * Request to write tag assignments into a file with exiftool.
 *
 * **Details**
 *
 * The service refuses an empty list of assignments before it runs exiftool.
 *
 * **Example** (Write one tag)
 *
 * ```ts
 * import { TagAssignment, WriteTagsRequest } from "@beep/exiftool/ExiftoolModels"
 *
 * const request = WriteTagsRequest.make({
 *   assignments: [TagAssignment.make({ tagName: "XMP-beepQA:sessionId", value: "qa-round-1" })],
 *   filePath: "./frame.png"
 * })
 * request.assignments.length // => 1
 * ```
 *
 * @see {@link WriteTagsRequest.Encoded} for the `assignments` and `filePath` fields
 * @category models
 */
export class WriteTagsRequest extends S.Opaque<WriteTagsRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    assignments: S.Array(TagAssignment).pipe(
      S.annotateKey({
        description: "Tag assignments applied in order; at least one is required at the service boundary."
      })
    ),
    filePath: S.String.pipe(
      S.annotateKey({ description: "File whose metadata is rewritten in place via temp-then-commit." })
    )
  }).pipe(
    $I.annotate("WriteTagsRequest", { description: "Request to write tag assignments into a file with exiftool." })
  )
) {
  /**
   * Decode a write-tags request from an unknown value.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace WriteTagsRequest {
  /**
   * {@link WriteTagsRequest} as it is encoded.
   *
   * @see {@link WriteTagsRequest} for the schema that checks the `assignments` and `filePath` fields
   * @category models
   */
  export interface Encoded {
    readonly assignments: ReadonlyArray<TagAssignment.Encoded>
    readonly filePath: string
  }
}

/**
 * Result of committing tag assignments into a file.
 *
 * **Example** (Make a write-tags result)
 *
 * ```ts
 * import { WriteTagsResult } from "@beep/exiftool/ExiftoolModels"
 *
 * WriteTagsResult.make({ filePath: "/frames/frame.png", tagsWritten: 1 }).tagsWritten // => 1
 * ```
 *
 * @see {@link WriteTagsResult.Encoded} for the `filePath` and `tagsWritten` fields
 * @category models
 */
export class WriteTagsResult extends S.Opaque<WriteTagsResult, { readonly brand: unique symbol }>()(
  S.Struct({
    filePath: S.String.pipe(S.annotateKey({ description: "Resolved file path whose metadata was rewritten." })),
    tagsWritten: TagCount.pipe(S.annotateKey({ description: "Number of tag assignments committed into the file." }))
  }).pipe($I.annotate("WriteTagsResult", { description: "Result of committing tag assignments into a file." }))
) {}

export declare namespace WriteTagsResult {
  /**
   * {@link WriteTagsResult} as it is encoded.
   *
   * @see {@link WriteTagsResult} for the schema that checks the `filePath` and `tagsWritten` fields
   * @category models
   */
  export interface Encoded {
    readonly filePath: string
    readonly tagsWritten: number
  }
}

/**
 * Capture provenance embedded into QA artifacts under the XMP-beepQA namespace.
 *
 * **Example** (Make QA provenance)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { BeepQaProvenance } from "@beep/exiftool/ExiftoolModels"
 *
 * const provenance = BeepQaProvenance.make({
 *   actionId: "act-9",
 *   capturedAtEpochMs: 1753900000000,
 *   scenarioName: "sash-drag",
 *   sessionId: "qa-round-1"
 * })
 * O.isNone(provenance.commitSha) // => true
 * ```
 *
 * @see {@link BeepQaProvenance.Encoded} for fields such as `actionId` and `capturedAtEpochMs`
 * @category models
 */
export class BeepQaProvenance extends S.Opaque<BeepQaProvenance, { readonly brand: unique symbol }>()(
  S.Struct({
    actionId: S.String.pipe(S.annotateKey({ description: "Identifier of the action event this artifact evidences." })),
    capturedAtEpochMs: EpochMilliseconds.pipe(
      S.annotateKey({ description: "Wall-clock capture instant in epoch milliseconds." })
    ),
    clockOffsetMs: S.Finite.pipe(
      S.annotateKey({
        description: "Video-clock to wall-clock offset in milliseconds, when correlation produced one."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    commitSha: S.String.pipe(
      S.annotateKey({ description: "Commit SHA the captured build was running, when known." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    scenarioName: S.String.pipe(S.annotateKey({ description: "QA scenario the artifact was captured under." })),
    sessionId: S.String.pipe(S.annotateKey({ description: "Capture session identifier the artifact belongs to." })),
    sourceVideo: S.String.pipe(
      S.annotateKey({ description: "Recording the artifact was extracted from, when applicable." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    toolVersions: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Tool-name to version map recorded at capture time, when known." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("BeepQaProvenance", {
      description: "Capture provenance embedded into QA artifacts under the XMP-beepQA namespace."
    })
  )
) {
  /**
   * Encode provenance into its encoded shape, each absent field left out.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace BeepQaProvenance {
  /**
   * {@link BeepQaProvenance} as it is encoded.
   *
   * @see {@link BeepQaProvenance} for the schema that checks fields such as `actionId` and `capturedAtEpochMs`
   * @category models
   */
  export interface Encoded {
    readonly actionId: string
    readonly capturedAtEpochMs: number
    readonly clockOffsetMs?: number
    readonly commitSha?: string
    readonly scenarioName: string
    readonly sessionId: string
    readonly sourceVideo?: string
    readonly toolVersions?: { readonly [x: string]: string }
  }
}

/**
 * Request to embed a BeepQaProvenance XMP packet into an image artifact.
 *
 * **Example** (Stamp a frame)
 *
 * ```ts
 * import { BeepQaProvenance, WriteXmpPacketRequest } from "@beep/exiftool/ExiftoolModels"
 *
 * const request = WriteXmpPacketRequest.make({
 *   filePath: "./frame.png",
 *   provenance: BeepQaProvenance.make({
 *     actionId: "act-9",
 *     capturedAtEpochMs: 1753900000000,
 *     scenarioName: "sash-drag",
 *     sessionId: "qa-round-1"
 *   })
 * })
 * request.provenance.sessionId // => "qa-round-1"
 * ```
 *
 * @see {@link WriteXmpPacketRequest.Encoded} for the `filePath` and `provenance` fields
 * @see {@link BeepQaProvenance} for the provenance written to the packet
 * @category models
 */
export class WriteXmpPacketRequest extends S.Opaque<WriteXmpPacketRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    filePath: S.String.pipe(
      S.annotateKey({ description: "Image artifact receiving the XMP-beepQA provenance packet." })
    ),
    provenance: S.Opaque<BeepQaProvenance>()(
      BeepQaProvenance.annotateKey({ description: "Provenance payload encoded into XMP-beepQA tag assignments." })
    )
  }).pipe(
    $I.annotate("WriteXmpPacketRequest", {
      description: "Request to embed a BeepQaProvenance XMP packet into an image artifact."
    })
  )
) {
  /**
   * Decode a write-XMP-packet request from an unknown value.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace WriteXmpPacketRequest {
  /**
   * {@link WriteXmpPacketRequest} as it is encoded.
   *
   * @see {@link WriteXmpPacketRequest} for the schema that checks the `filePath` and `provenance` fields
   * @category models
   */
  export interface Encoded {
    readonly filePath: string
    readonly provenance: BeepQaProvenance.Encoded
  }
}

/**
 * Decode an unknown value into a read-tags request.
 *
 * **Details**
 *
 * Unary, with no data-last form, because the input is unknown; pass parse options to
 * `ReadTagsRequest.decodeUnknownEffect` directly.
 *
 * **Example** (Decode a read-tags request)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { decodeReadTagsRequest } from "@beep/exiftool/ExiftoolModels"
 *
 * Effect.runSync(decodeReadTagsRequest({ filePath: "./frame.png" })).numeric // => false
 * ```
 *
 * @category converting
 */
export const decodeReadTagsRequest = (input: unknown): Effect.Effect<ReadTagsRequest, S.SchemaError> =>
  ReadTagsRequest.decodeUnknownEffect(input)

/**
 * Decode an unknown value into a write-tags request.
 *
 * **Details**
 *
 * Unary, with no data-last form, because the input is unknown; pass parse options to
 * `WriteTagsRequest.decodeUnknownEffect` directly.
 *
 * **Example** (Decode a write-tags request)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { decodeWriteTagsRequest } from "@beep/exiftool/ExiftoolModels"
 *
 * const request = Effect.runSync(
 *   decodeWriteTagsRequest({
 *     assignments: [{ tagName: "XMP-beepQA:sessionId", value: "qa-round-1" }],
 *     filePath: "./frame.png"
 *   })
 * )
 * request.assignments.length // => 1
 * ```
 *
 * @category converting
 */
export const decodeWriteTagsRequest = (input: unknown): Effect.Effect<WriteTagsRequest, S.SchemaError> =>
  WriteTagsRequest.decodeUnknownEffect(input)

/**
 * Decode an unknown value into a write-XMP-packet request.
 *
 * **Details**
 *
 * Unary, with no data-last form, because the input is unknown; pass parse options to
 * `WriteXmpPacketRequest.decodeUnknownEffect` directly.
 *
 * **Example** (Decode an XMP packet request)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { decodeWriteXmpPacketRequest } from "@beep/exiftool/ExiftoolModels"
 *
 * const request = Effect.runSync(
 *   decodeWriteXmpPacketRequest({
 *     filePath: "./frame.png",
 *     provenance: {
 *       actionId: "act-9",
 *       capturedAtEpochMs: 1753900000000,
 *       scenarioName: "sash-drag",
 *       sessionId: "qa-round-1"
 *     }
 *   })
 * )
 * request.provenance.actionId // => "act-9"
 * ```
 *
 * @category converting
 */
export const decodeWriteXmpPacketRequest = (input: unknown): Effect.Effect<WriteXmpPacketRequest, S.SchemaError> =>
  WriteXmpPacketRequest.decodeUnknownEffect(input)
