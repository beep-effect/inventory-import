/**
 * Strategy schemas for file-processing engine selection and V1 support.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../internal/identity.ts"

/**
 * Operation kinds modeled by the file-processing capability.
 *
 * **Example** (Check the process kind)
 *
 * ```ts
 * import { FileProcessingOperationKind } from "@beep/file-processing/Strategy/Strategy"
 *
 * FileProcessingOperationKind.is.Process("Process") // => true
 * ```
 *
 * @see {@link FileProcessingOperationKind.Encoded} for the input alternatives including `"Detect"` and `"Extract"`
 * @category models
 */
export const FileProcessingOperationKind = LiteralKit(["Detect", "Extract", "ExportArchive", "Process"]).pipe(
  $I.annotate("FileProcessingOperationKind", {
    description: "Operation kinds modeled by the file-processing capability."
  })
)

export type FileProcessingOperationKind = typeof FileProcessingOperationKind.Type

export declare namespace FileProcessingOperationKind {
  /**
   * Encoded representation of {@link FileProcessingOperationKind}.
   *
   * @see {@link FileProcessingOperationKind} for the schema that distinguishes the cases including `"Detect"` and `"Extract"`
   * @category models
   */
  export type Encoded = "Detect" | "Extract" | "ExportArchive" | "Process"
}

/**
 * Engine families selectable by file-processing strategies.
 *
 * **Example** (Check the Tika family)
 *
 * ```ts
 * import { FileProcessingEngineFamily } from "@beep/file-processing/Strategy/Strategy"
 *
 * FileProcessingEngineFamily.is.Tika("Tika") // => true
 * ```
 *
 * @see {@link FileProcessingEngineFamily.Encoded} for the input alternatives including `"Auto"` and `"Tika"`
 * @category models
 */
export const FileProcessingEngineFamily = LiteralKit(["Auto", "Tika", "Libpff", "Test"]).pipe(
  $I.annotate("FileProcessingEngineFamily", {
    description: "Engine families selectable by file-processing strategies."
  })
)

export type FileProcessingEngineFamily = typeof FileProcessingEngineFamily.Type

export declare namespace FileProcessingEngineFamily {
  /**
   * Encoded representation of {@link FileProcessingEngineFamily}.
   *
   * @see {@link FileProcessingEngineFamily} for the schema that distinguishes the cases including `"Auto"` and `"Tika"`
   * @category models
   */
  export type Encoded = "Auto" | "Tika" | "Libpff" | "Test"
}

/**
 * Capability advertised by a file-processing engine.
 *
 * **Example** (Check the child export capability)
 *
 * ```ts
 * import { FileProcessingCapability } from "@beep/file-processing/Strategy/Strategy"
 *
 * FileProcessingCapability.is.ExportChildren("ExportChildren") // => true
 * ```
 *
 * @see {@link FileProcessingCapability.Encoded} for the input alternatives including `"Detect"` and `"ExtractText"`
 * @category models
 */
export const FileProcessingCapability = LiteralKit(["Detect", "ExtractText", "ExtractMetadata", "ExportChildren"]).pipe(
  $I.annotate("FileProcessingCapability", {
    description: "Capability advertised by a file-processing engine."
  })
)

export type FileProcessingCapability = typeof FileProcessingCapability.Type

export declare namespace FileProcessingCapability {
  /**
   * Encoded representation of {@link FileProcessingCapability}.
   *
   * @see {@link FileProcessingCapability} for the schema that distinguishes the cases including `"Detect"` and `"ExtractText"`
   * @category models
   */
  export type Encoded = "Detect" | "ExtractText" | "ExtractMetadata" | "ExportChildren"
}

const fileFormatFamilies = [
  "Doc",
  "Docx",
  "Docm",
  "Rtf",
  "Html",
  "Xhtml",
  "PdfTextLayer",
  "Pst",
  "Eml",
  "Msg",
  "PlainText",
  "Markdown",
  "ImageMetadata",
  "Xls",
  "Xlsx",
  "Unknown"
] as const

/**
 * Deterministic file format families recognized by V1 file processing.
 *
 * **Details**
 *
 * `fromExtension` classifies a bare file extension, `fromMediaType` a detected media type (saved mail only), and
 * `processCapability` names the capability a full processing pass needs for a format.
 *
 * **Example** (Classify an extension)
 *
 * ```ts
 * import { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
 *
 * FileFormatFamily.fromExtension("pdf") // => "PdfTextLayer"
 * FileFormatFamily.processCapability("ImageMetadata") // => "ExtractMetadata"
 * ```
 *
 * @see {@link FileFormatFamily.Encoded} for the input alternatives including `"Doc"` and `"Docx"`
 * @see {@link FileProcessingCapability} for the operations available for a format
 * @category models
 */
export const FileFormatFamily = LiteralKit(fileFormatFamilies).pipe(
  $I.annotate("FileFormatFamily", {
    description: "Deterministic file format families recognized by V1 file processing."
  }),
  withStatics((schema) => ({
    fromExtension: Match.type<string | undefined>().pipe(
      Match.when("doc", () => "Doc" as const),
      Match.when("docx", () => "Docx" as const),
      Match.when("docm", () => "Docm" as const),
      Match.when("rtf", () => "Rtf" as const),
      Match.whenOr("htm", "html", () => "Html" as const),
      Match.when("xhtml", () => "Xhtml" as const),
      Match.when("pdf", () => "PdfTextLayer" as const),
      Match.when("pst", () => "Pst" as const),
      Match.when("eml", () => "Eml" as const),
      Match.when("msg", () => "Msg" as const),
      Match.whenOr("txt", "text", () => "PlainText" as const),
      Match.whenOr("md", "markdown", () => "Markdown" as const),
      Match.whenOr("bmp", "gif", "jpeg", "jpg", "png", "tif", "tiff", "webp", () => "ImageMetadata" as const),
      Match.when("xls", () => "Xls" as const),
      Match.when("xlsx", () => "Xlsx" as const),
      Match.orElse(() => "Unknown" as const)
    ),
    fromMediaType: Match.type<string | undefined>().pipe(
      Match.when("message/rfc822", () => "Eml" as const),
      Match.when("application/vnd.ms-outlook", () => "Msg" as const),
      Match.orElse(() => "Unknown" as const)
    ),
    processCapability: (format: (typeof fileFormatFamilies)[number]): FileProcessingCapability =>
      schema.is.ImageMetadata(format) ? "ExtractMetadata" : "ExtractText"
  }))
)

export type FileFormatFamily = typeof FileFormatFamily.Type

export declare namespace FileFormatFamily {
  /**
   * Encoded representation of {@link FileFormatFamily}.
   *
   * @see {@link FileFormatFamily} for the schema that distinguishes the cases including `"Doc"` and `"Docx"`
   * @category models
   */
  export type Encoded =
    | "Doc"
    | "Docx"
    | "Docm"
    | "Rtf"
    | "Html"
    | "Xhtml"
    | "PdfTextLayer"
    | "Pst"
    | "Eml"
    | "Msg"
    | "PlainText"
    | "Markdown"
    | "ImageMetadata"
    | "Xls"
    | "Xlsx"
    | "Unknown"
}

/**
 * Whether an engine can process the source format in the current run.
 *
 * **Example** (Check the deferred disposition)
 *
 * ```ts
 * import { FileProcessingSupportDisposition } from "@beep/file-processing/Strategy/Strategy"
 *
 * FileProcessingSupportDisposition.is.Deferred("Deferred") // => true
 * ```
 *
 * @see {@link FileProcessingSupportDisposition.Encoded} for the input alternatives including `"Supported"` and `"Deferred"`
 * @category models
 */
export const FileProcessingSupportDisposition = LiteralKit(["Supported", "Deferred", "Unsupported"]).pipe(
  $I.annotate("FileProcessingSupportDisposition", {
    description: "Whether an engine can process the source format in the current run."
  })
)

export type FileProcessingSupportDisposition = typeof FileProcessingSupportDisposition.Type

export declare namespace FileProcessingSupportDisposition {
  /**
   * Encoded representation of {@link FileProcessingSupportDisposition}.
   *
   * @see {@link FileProcessingSupportDisposition} for the schema that distinguishes the cases including `"Supported"` and `"Deferred"`
   * @category models
   */
  export type Encoded = "Supported" | "Deferred" | "Unsupported"
}

/**
 * Machine-readable reason for a deterministic skipped source.
 *
 * **Example** (Check a skip reason)
 *
 * ```ts
 * import { FileProcessingSkipReason } from "@beep/file-processing/Strategy/Strategy"
 *
 * FileProcessingSkipReason.is.OperationNotRequired("OperationNotRequired") // => true
 * ```
 *
 * @see {@link FileProcessingSkipReason.Encoded} for the input alternatives including `"EngineUnavailable"` and `"EncryptedSource"`
 * @category models
 */
export const FileProcessingSkipReason = LiteralKit([
  "EngineUnavailable",
  "EncryptedSource",
  "FixtureUnavailable",
  "FormatOutOfScope",
  "OcrDisabled",
  "OutputBudgetExceeded",
  "UnsupportedFormat",
  "OperationNotRequired"
]).pipe(
  $I.annotate("FileProcessingSkipReason", {
    description: "Machine-readable reason for a deterministic skipped source."
  })
)

export type FileProcessingSkipReason = typeof FileProcessingSkipReason.Type

export declare namespace FileProcessingSkipReason {
  /**
   * Encoded representation of {@link FileProcessingSkipReason}.
   *
   * @see {@link FileProcessingSkipReason} for the schema that distinguishes the cases including `"EngineUnavailable"` and `"EncryptedSource"`
   * @category models
   */
  export type Encoded =
    | "EngineUnavailable"
    | "EncryptedSource"
    | "FixtureUnavailable"
    | "FormatOutOfScope"
    | "OcrDisabled"
    | "OutputBudgetExceeded"
    | "UnsupportedFormat"
    | "OperationNotRequired"
}

/**
 * Engine preference requested for a file-processing operation.
 *
 * **Example** (Prefer any engine)
 *
 * ```ts
 * import { StrategyPreference } from "@beep/file-processing/Strategy/Strategy"
 *
 * StrategyPreference.make({ engine: "Auto" }).engine // => "Auto"
 * ```
 *
 * @see {@link StrategyPreference.Encoded} for the `engine` field
 * @category models
 */
export class StrategyPreference extends S.Opaque<StrategyPreference, { readonly brand: unique symbol }>()(
  S.Struct({
    engine: FileProcessingEngineFamily
  }).pipe(
    $I.annotate("StrategyPreference", {
      description: "Engine preference requested for a file-processing operation."
    })
  )
) {}

export declare namespace StrategyPreference {
  /**
   * Encoded representation of {@link StrategyPreference}.
   *
   * @see {@link StrategyPreference} for the schema that checks the `engine` field
   * @category models
   */
  export interface Encoded {
    readonly engine: FileProcessingEngineFamily.Encoded
  }
}

/**
 * Resolved strategy for a supported source artifact operation.
 *
 * **Example** (Make a supported strategy)
 *
 * ```ts
 * import { SupportedSelectedStrategy } from "@beep/file-processing/Strategy/Strategy"
 *
 * const strategy = SupportedSelectedStrategy.make({
 *   disposition: "Supported",
 *   engine: "Tika",
 *   format: "Docx",
 *   operationKind: "Extract"
 * })
 * strategy.disposition // => "Supported"
 * ```
 *
 * @see {@link SupportedSelectedStrategy.Encoded} for fields such as `disposition` and `engine`
 * @category models
 */
export class SupportedSelectedStrategy extends S.Opaque<SupportedSelectedStrategy, { readonly brand: unique symbol }>()(
  S.Struct({
    disposition: S.tag("Supported"),
    engine: FileProcessingEngineFamily,
    format: FileFormatFamily,
    operationKind: FileProcessingOperationKind
  }).pipe(
    $I.annotate("SupportedSelectedStrategy", {
      description: "Resolved strategy for a supported source artifact operation."
    })
  )
) {}

export declare namespace SupportedSelectedStrategy {
  /**
   * Encoded representation of {@link SupportedSelectedStrategy}.
   *
   * @see {@link SupportedSelectedStrategy} for the schema that checks fields such as `disposition` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly disposition: "Supported"
    readonly engine: FileProcessingEngineFamily.Encoded
    readonly format: FileFormatFamily.Encoded
    readonly operationKind: FileProcessingOperationKind.Encoded
  }
}

/**
 * Resolved strategy for an intentionally deferred source artifact operation.
 *
 * **Example** (Make a deferred strategy)
 *
 * ```ts
 * import { DeferredSelectedStrategy } from "@beep/file-processing/Strategy/Strategy"
 *
 * const strategy = DeferredSelectedStrategy.make({
 *   disposition: "Deferred",
 *   engine: "Libpff",
 *   format: "Pst",
 *   operationKind: "ExportArchive",
 *   skipReason: "EngineUnavailable"
 * })
 * strategy.skipReason // => "EngineUnavailable"
 * ```
 *
 * @see {@link DeferredSelectedStrategy.Encoded} for fields such as `disposition` and `engine`
 * @category models
 */
export class DeferredSelectedStrategy extends S.Opaque<DeferredSelectedStrategy, { readonly brand: unique symbol }>()(
  S.Struct({
    disposition: S.tag("Deferred"),
    engine: FileProcessingEngineFamily,
    format: FileFormatFamily,
    operationKind: FileProcessingOperationKind,
    skipReason: FileProcessingSkipReason
  }).pipe(
    $I.annotate("DeferredSelectedStrategy", {
      description: "Resolved strategy for an intentionally deferred source artifact operation."
    })
  )
) {}

export declare namespace DeferredSelectedStrategy {
  /**
   * Encoded representation of {@link DeferredSelectedStrategy}.
   *
   * @see {@link DeferredSelectedStrategy} for the schema that checks fields such as `disposition` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly disposition: "Deferred"
    readonly engine: FileProcessingEngineFamily.Encoded
    readonly format: FileFormatFamily.Encoded
    readonly operationKind: FileProcessingOperationKind.Encoded
    readonly skipReason: FileProcessingSkipReason.Encoded
  }
}

/**
 * Resolved strategy for an unsupported source artifact operation.
 *
 * **Example** (Make an unsupported strategy)
 *
 * ```ts
 * import { UnsupportedSelectedStrategy } from "@beep/file-processing/Strategy/Strategy"
 *
 * const strategy = UnsupportedSelectedStrategy.make({
 *   disposition: "Unsupported",
 *   engine: "Tika",
 *   format: "Xls",
 *   operationKind: "Extract",
 *   skipReason: "FormatOutOfScope"
 * })
 * strategy.format // => "Xls"
 * ```
 *
 * @see {@link UnsupportedSelectedStrategy.Encoded} for fields such as `disposition` and `engine`
 * @category models
 */
export class UnsupportedSelectedStrategy extends S.Opaque<
  UnsupportedSelectedStrategy,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    disposition: S.tag("Unsupported"),
    engine: FileProcessingEngineFamily,
    format: FileFormatFamily,
    operationKind: FileProcessingOperationKind,
    skipReason: FileProcessingSkipReason
  }).pipe(
    $I.annotate("UnsupportedSelectedStrategy", {
      description: "Resolved strategy for an unsupported source artifact operation."
    })
  )
) {}

export declare namespace UnsupportedSelectedStrategy {
  /**
   * Encoded representation of {@link UnsupportedSelectedStrategy}.
   *
   * @see {@link UnsupportedSelectedStrategy} for the schema that checks fields such as `disposition` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly disposition: "Unsupported"
    readonly engine: FileProcessingEngineFamily.Encoded
    readonly format: FileFormatFamily.Encoded
    readonly operationKind: FileProcessingOperationKind.Encoded
    readonly skipReason: FileProcessingSkipReason.Encoded
  }
}

/**
 * Resolved engine and support strategy for a source artifact operation.
 *
 * **Example** (Read a deferred strategy)
 *
 * ```ts
 * import { DeferredSelectedStrategy, SelectedStrategy } from "@beep/file-processing/Strategy/Strategy"
 *
 * const strategy = DeferredSelectedStrategy.make({
 *   disposition: "Deferred",
 *   engine: "Libpff",
 *   format: "Pst",
 *   operationKind: "ExportArchive",
 *   skipReason: "EngineUnavailable"
 * })
 * SelectedStrategy.guards.Deferred(strategy) // => true
 * ```
 *
 * @see {@link SelectedStrategy.Encoded} for the input alternatives including `SupportedSelectedStrategy.Encoded` and `DeferredSelectedStrategy.Encoded`
 * @category models
 */
export const SelectedStrategy = S.Union([
  SupportedSelectedStrategy,
  DeferredSelectedStrategy,
  UnsupportedSelectedStrategy
]).pipe(
  S.toTaggedUnion("disposition"),
  $I.annotate("SelectedStrategy", {
    description: "Resolved engine and support strategy for a source artifact operation."
  })
)

export type SelectedStrategy = typeof SelectedStrategy.Type

export declare namespace SelectedStrategy {
  /**
   * Encoded representation of {@link SelectedStrategy}.
   *
   * @see {@link SelectedStrategy} for the schema that distinguishes the cases including `SupportedSelectedStrategy.Encoded` and `DeferredSelectedStrategy.Encoded`
   * @category models
   */
  export type Encoded =
    | SupportedSelectedStrategy.Encoded
    | DeferredSelectedStrategy.Encoded
    | UnsupportedSelectedStrategy.Encoded
}

/**
 * Runtime-neutral descriptor for a file-processing engine implementation.
 *
 * **Details**
 *
 * `matchesPreference` accepts the `Auto` preference or the descriptor's own engine family; `supportsCapability` and
 * `supportsFormat` read the advertised lists.
 *
 * **Example** (Describe a Tika engine)
 *
 * ```ts
 * import { FileProcessingEngineDescriptor } from "@beep/file-processing/Strategy/Strategy"
 *
 * const descriptor = FileProcessingEngineDescriptor.make({
 *   capabilities: ["Detect", "ExtractText"],
 *   engine: "Tika",
 *   name: "apache-tika",
 *   supportedFormats: ["Docx", "PdfTextLayer"],
 *   version: "2.9.0"
 * })
 * descriptor.supportsFormat("Docx") // => true
 * descriptor.matchesPreference("Auto") // => true
 * ```
 *
 * @see {@link FileProcessingEngineDescriptor.Encoded} for fields such as `capabilities` and `engine`
 * @category models
 */
export class FileProcessingEngineDescriptor extends S.Class<
  FileProcessingEngineDescriptor,
  { readonly brand: unique symbol }
>($I.id("FileProcessingEngineDescriptor"))(
  {
    capabilities: S.Array(FileProcessingCapability),
    engine: FileProcessingEngineFamily,
    name: S.String,
    supportedFormats: S.Array(FileFormatFamily),
    version: S.optionalKey(S.String)
  },
  {
    description: "Runtime-neutral descriptor for a file-processing engine implementation."
  }
) {
  matchesPreference(preferredEngine: FileProcessingEngineFamily): boolean {
    return FileProcessingEngineFamily.is.Auto(preferredEngine) || this.engine === preferredEngine
  }

  supportsCapability(capability: FileProcessingCapability): boolean {
    return A.contains(this.capabilities, capability)
  }

  supportsFormat(format: FileFormatFamily): boolean {
    return A.contains(this.supportedFormats, format)
  }
}

export declare namespace FileProcessingEngineDescriptor {
  /**
   * Encoded representation of {@link FileProcessingEngineDescriptor}.
   *
   * @see {@link FileProcessingEngineDescriptor} for the schema that checks fields such as `capabilities` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly capabilities: ReadonlyArray<FileProcessingCapability.Encoded>
    readonly engine: FileProcessingEngineFamily.Encoded
    readonly name: string
    readonly supportedFormats: ReadonlyArray<FileFormatFamily.Encoded>
    readonly version?: string
  }
}

/**
 * Classify a bare file extension into its deterministic format family.
 *
 * **Details**
 *
 * This is the canonical extension-to-format mapping shared by detection engines and processing pipelines; unknown
 * extensions classify as `Unknown`.
 *
 * **Example** (Classify known and unknown extensions)
 *
 * ```ts
 * import { classifyFormatFromExtension } from "@beep/file-processing/Strategy/Strategy"
 *
 * classifyFormatFromExtension("docx") // => "Docx"
 * classifyFormatFromExtension("zip") // => "Unknown"
 * ```
 *
 * @category converting
 */
export const classifyFormatFromExtension: (extension: string | undefined) => FileFormatFamily =
  FileFormatFamily.fromExtension

/**
 * Classify a detected media type into its deterministic format family.
 *
 * **Details**
 *
 * Covers the formats whose files commonly arrive without a telling extension: saved mail as RFC 822 messages and
 * Outlook MSG items. Every other media type classifies as `Unknown`, so callers try the extension first.
 *
 * **Example** (Classify saved mail media types)
 *
 * ```ts
 * import { classifyFormatFromMediaType } from "@beep/file-processing/Strategy/Strategy"
 *
 * classifyFormatFromMediaType("message/rfc822") // => "Eml"
 * classifyFormatFromMediaType("application/vnd.ms-outlook") // => "Msg"
 * classifyFormatFromMediaType("application/zip") // => "Unknown"
 * ```
 *
 * @category converting
 */
export const classifyFormatFromMediaType: (mediaType: string | undefined) => FileFormatFamily =
  FileFormatFamily.fromMediaType

/**
 * Classify a source by extension first, then by its detected media type.
 *
 * **Details**
 *
 * `extension` is the bare file extension, if the source has one; `mediaType` is the detected media type, if one is
 * known. Returns `Unknown` when neither hint is recognized.
 *
 * @category converting
 */
export const classifySourceFormat: {
  /**
   * Data-last: fix the media type, then classify an extension.
   *
   * **Example** (Fall back to a fixed media type)
   *
   * ```ts
   * import { classifySourceFormat } from "@beep/file-processing/Strategy/Strategy"
   *
   * classifySourceFormat("message/rfc822")("bin") // => "Eml"
   * ```
   */
  (mediaType: string | undefined): (extension: string | undefined) => FileFormatFamily
  /**
   * Data-first: the extension and the media type.
   *
   * **Example** (Fall back to the media type)
   *
   * ```ts
   * import { classifySourceFormat } from "@beep/file-processing/Strategy/Strategy"
   *
   * classifySourceFormat("eml", undefined) // => "Eml"
   * classifySourceFormat("bin", "application/vnd.ms-outlook") // => "Msg"
   * classifySourceFormat(undefined, undefined) // => "Unknown"
   * ```
   */
  (extension: string | undefined, mediaType: string | undefined): FileFormatFamily
} = dual(2, (extension: string | undefined, mediaType: string | undefined): FileFormatFamily => {
  const byExtension = classifyFormatFromExtension(extension)
  return FileFormatFamily.is.Unknown(byExtension) ? classifyFormatFromMediaType(mediaType) : byExtension
})
