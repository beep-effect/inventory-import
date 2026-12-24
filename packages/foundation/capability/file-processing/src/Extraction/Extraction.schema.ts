/**
 * Extraction result schemas for file processing: text spans, extraction and archive-export results, and the result of
 * a full processing pass.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ArtifactId, ArtifactReference, OperationId } from "../Artifact/Artifact.schema.ts"
import { FileFormatFamily, FileProcessingSkipReason } from "../Strategy/Strategy.schema.ts"
import { $I } from "../internal/identity.ts"

/**
 * Extracted text span with byte or character offsets supplied by the engine.
 *
 * **Details**
 *
 * The base accepts any two offsets; {@link TextSpan} adds the check that the end is not before the start.
 *
 * **Example** (Make an unchecked span)
 *
 * ```ts
 * import { TextSpanBase } from "@beep/file-processing/Extraction/Extraction"
 *
 * const span = TextSpanBase.make({ endOffset: 4, startOffset: 12, text: "claim 1" })
 * span.startOffset // => 12
 * ```
 *
 * @see {@link TextSpanBase.Encoded} for fields such as `endOffset` and `startOffset`
 * @category models
 */
export class TextSpanBase extends S.Opaque<TextSpanBase, { readonly brand: unique symbol }>()(
  S.Struct({
    endOffset: S.Natural,
    startOffset: S.Natural,
    text: S.String
  }).pipe(
    $I.annotate("TextSpanBase", {
      description: "Extracted text span with byte or character offsets supplied by the engine."
    })
  )
) {}

export declare namespace TextSpanBase {
  /**
   * Encoded representation of {@link TextSpanBase}.
   *
   * @see {@link TextSpanBase} for the schema that checks fields such as `endOffset` and `startOffset`
   * @category models
   */
  export interface Encoded {
    readonly endOffset: number
    readonly startOffset: number
    readonly text: string
  }
}

/**
 * Per-source processing status used in sources.jsonl.
 *
 * **Example** (Check the skipped status)
 *
 * ```ts
 * import { SourceProcessingStatus } from "@beep/file-processing/Extraction/Extraction"
 *
 * SourceProcessingStatus.is.Skipped("Skipped") // => true
 * ```
 *
 * @see {@link SourceProcessingStatus.Encoded} for the input alternatives including `"Succeeded"` and `"Skipped"`
 * @category models
 */
export const SourceProcessingStatus = LiteralKit(["Succeeded", "Skipped", "Failed"]).pipe(
  $I.annotate("SourceProcessingStatus", {
    description: "Per-source processing status used in sources.jsonl."
  })
)

export type SourceProcessingStatus = typeof SourceProcessingStatus.Type

export declare namespace SourceProcessingStatus {
  /**
   * Encoded representation of {@link SourceProcessingStatus}.
   *
   * @see {@link SourceProcessingStatus} for the schema that distinguishes the cases including `"Succeeded"` and `"Skipped"`
   * @category models
   */
  export type Encoded = "Succeeded" | "Skipped" | "Failed"
}

/**
 * Reference to a text artifact emitted for one extraction operation.
 *
 * **Example** (Reference an emitted text artifact)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, ArtifactReference, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { TextArtifactReference } from "@beep/file-processing/Extraction/Extraction"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const reference = TextArtifactReference.make({
 *   artifact: ArtifactReference.make({
 *     id: Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`)),
 *     relativePath: PosixPath.make("text/README.txt")
 *   }),
 *   operationId: Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`))
 * })
 * reference.artifact.relativePath // => "text/README.txt"
 * ```
 *
 * @see {@link TextArtifactReference.Encoded} for the `artifact` and `operationId` fields
 * @category models
 */
export class TextArtifactReference extends S.Opaque<TextArtifactReference, { readonly brand: unique symbol }>()(
  S.Struct({
    artifact: ArtifactReference,
    operationId: OperationId
  }).pipe(
    $I.annotate("TextArtifactReference", {
      description: "Reference to a text artifact emitted for one extraction operation."
    })
  )
) {}

export declare namespace TextArtifactReference {
  /**
   * Encoded representation of {@link TextArtifactReference}.
   *
   * @see {@link TextArtifactReference} for the schema that checks the `artifact` and `operationId` fields
   * @category models
   */
  export interface Encoded {
    readonly artifact: ArtifactReference.Encoded
    readonly operationId: OperationId.Encoded
  }
}

/**
 * Text span whose end offset is not before its start offset.
 *
 * **Example** (Refuse a reversed span)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Exit from "effect/Exit"
 * import { TextSpan } from "@beep/file-processing/Extraction/Extraction"
 *
 * const reversed = { endOffset: 4, startOffset: 12, text: "claim 1" }
 * TextSpan.decodeUnknownEffect(reversed).pipe(Effect.runSyncExit, Exit.isFailure) // => true
 * TextSpan.make({ endOffset: 5, startOffset: 0, text: "hello" }).text // => "hello"
 * ```
 *
 * @see {@link TextSpan.Encoded} for fields such as `endOffset` and `startOffset`
 * @see {@link TextSpanBase} for the offsets before the span checks run
 * @category models
 */
export const TextSpan = TextSpanBase.check(
  S.makeFilter(
    ({ endOffset, startOffset }) =>
      endOffset >= startOffset ? undefined : "Expected endOffset to be greater than or equal to startOffset.",
    {
      title: "Text Span Offset Order",
      description: "Checks that a text span's end offset is greater than or equal to its start offset."
    }
  )
).pipe(
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  })),
  $I.annotate("TextSpan", {
    description: "Text span whose end offset is not before its start offset."
  })
)

export type TextSpan = typeof TextSpan.Type

export declare namespace TextSpan {
  /**
   * Encoded representation of {@link TextSpan}.
   *
   * @see {@link TextSpan} for the schema that checks fields such as `endOffset` and `startOffset`
   * @category models
   */
  export interface Encoded {
    readonly endOffset: number
    readonly startOffset: number
    readonly text: string
  }
}

/**
 * Runtime-neutral text and metadata extraction result.
 *
 * **Example** (Make an extraction result)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { ExtractionResult } from "@beep/file-processing/Extraction/Extraction"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const result = ExtractionResult.make({
 *   engine: "beep-test",
 *   format: "PlainText",
 *   metadata: { language: "en" },
 *   operationId: Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`)),
 *   sourceArtifactId: Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`)),
 *   text: "hello",
 *   warnings: []
 * })
 * result.metadata.language // => "en"
 * ```
 *
 * @see {@link ExtractionResult.Encoded} for fields such as `engine` and `engineVersion`
 * @category models
 */
export class ExtractionResult extends S.Opaque<ExtractionResult, { readonly brand: unique symbol }>()(
  S.Struct({
    engine: S.String,
    engineVersion: S.optionalKey(S.String),
    format: FileFormatFamily,
    metadata: S.Record(S.String, S.String),
    operationId: OperationId,
    sourceArtifactId: ArtifactId,
    text: S.optionalKey(S.String),
    textArtifact: S.optionalKey(TextArtifactReference),
    warnings: S.Array(S.String)
  }).pipe(
    $I.annotate("ExtractionResult", {
      description: "Runtime-neutral text and metadata extraction result."
    })
  )
) {}

export declare namespace ExtractionResult {
  /**
   * Encoded representation of {@link ExtractionResult}.
   *
   * @see {@link ExtractionResult} for the schema that checks fields such as `engine` and `engineVersion`
   * @category models
   */
  export interface Encoded {
    readonly engine: string
    readonly engineVersion?: string
    readonly format: FileFormatFamily.Encoded
    readonly metadata: { readonly [x: string]: string }
    readonly operationId: OperationId.Encoded
    readonly sourceArtifactId: ArtifactId.Encoded
    readonly text?: string
    readonly textArtifact?: TextArtifactReference.Encoded
    readonly warnings: ReadonlyArray<string>
  }
}

/**
 * Runtime-neutral child artifact export result for archive-like source files.
 *
 * **Example** (Make an empty archive export)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { ArchiveExportResult } from "@beep/file-processing/Extraction/Extraction"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const result = ArchiveExportResult.make({
 *   children: [],
 *   engine: "libpff",
 *   operationId: Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`)),
 *   sourceArtifactId: Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`)),
 *   warnings: []
 * })
 * result.engine // => "libpff"
 * ```
 *
 * @see {@link ArchiveExportResult.Encoded} for fields such as `children` and `engine`
 * @category models
 */
export class ArchiveExportResult extends S.Opaque<ArchiveExportResult, { readonly brand: unique symbol }>()(
  S.Struct({
    children: S.Array(ArtifactReference),
    engine: S.String,
    operationId: OperationId,
    sourceArtifactId: ArtifactId,
    warnings: S.Array(S.String)
  }).pipe(
    $I.annotate("ArchiveExportResult", {
      description: "Runtime-neutral child artifact export result for archive-like source files."
    })
  )
) {}

export declare namespace ArchiveExportResult {
  /**
   * Encoded representation of {@link ArchiveExportResult}.
   *
   * @see {@link ArchiveExportResult} for the schema that checks fields such as `children` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<ArtifactReference.Encoded>
    readonly engine: string
    readonly operationId: OperationId.Encoded
    readonly sourceArtifactId: ArtifactId.Encoded
    readonly warnings: ReadonlyArray<string>
  }
}

/**
 * Full source processing result for text or metadata extraction.
 *
 * **Example** (Read the kind of an extracted result)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { ExtractedProcessFileResult, ExtractionResult } from "@beep/file-processing/Extraction/Extraction"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const operationId = Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`))
 * const sourceArtifactId = Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`))
 * const extraction = ExtractionResult.make({
 *   engine: "beep-test",
 *   format: "Markdown",
 *   metadata: {},
 *   operationId,
 *   sourceArtifactId,
 *   text: "hello",
 *   warnings: []
 * })
 * const result = ExtractedProcessFileResult.make({
 *   engine: "beep-test",
 *   extraction,
 *   format: "Markdown",
 *   operationId,
 *   resultKind: "Extracted",
 *   sourceArtifactId,
 *   warnings: []
 * })
 * result.resultKind // => "Extracted"
 * ```
 *
 * @see {@link ExtractedProcessFileResult.Encoded} for fields such as `engine` and `extraction`
 * @category models
 */
export class ExtractedProcessFileResult extends S.Opaque<
  ExtractedProcessFileResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    engine: S.String,
    extraction: ExtractionResult,
    format: FileFormatFamily,
    operationId: OperationId,
    resultKind: S.tag("Extracted"),
    sourceArtifactId: ArtifactId,
    warnings: S.Array(S.String)
  }).pipe(
    $I.annotate("ExtractedProcessFileResult", {
      description: "Full source processing result for text or metadata extraction."
    })
  )
) {}

export declare namespace ExtractedProcessFileResult {
  /**
   * Encoded representation of {@link ExtractedProcessFileResult}.
   *
   * @see {@link ExtractedProcessFileResult} for the schema that checks fields such as `engine` and `extraction`
   * @category models
   */
  export interface Encoded {
    readonly engine: string
    readonly extraction: ExtractionResult.Encoded
    readonly format: FileFormatFamily.Encoded
    readonly operationId: OperationId.Encoded
    readonly resultKind: "Extracted"
    readonly sourceArtifactId: ArtifactId.Encoded
    readonly warnings: ReadonlyArray<string>
  }
}

/**
 * Full source processing result for archive child export.
 *
 * **Example** (Read the kind of an archive-export result)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { ArchiveExportProcessFileResult, ArchiveExportResult } from "@beep/file-processing/Extraction/Extraction"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const operationId = Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`))
 * const sourceArtifactId = Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`))
 * const archiveExport = ArchiveExportResult.make({
 *   children: [],
 *   engine: "libpff",
 *   operationId,
 *   sourceArtifactId,
 *   warnings: []
 * })
 * const result = ArchiveExportProcessFileResult.make({
 *   archiveExport,
 *   engine: "libpff",
 *   format: "Pst",
 *   operationId,
 *   resultKind: "ArchiveExported",
 *   sourceArtifactId,
 *   warnings: []
 * })
 * result.resultKind // => "ArchiveExported"
 * ```
 *
 * @see {@link ArchiveExportProcessFileResult.Encoded} for fields such as `archiveExport` and `engine`
 * @category models
 */
export class ArchiveExportProcessFileResult extends S.Opaque<
  ArchiveExportProcessFileResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    archiveExport: ArchiveExportResult,
    engine: S.String,
    format: FileFormatFamily,
    operationId: OperationId,
    resultKind: S.tag("ArchiveExported"),
    sourceArtifactId: ArtifactId,
    warnings: S.Array(S.String)
  }).pipe(
    $I.annotate("ArchiveExportProcessFileResult", {
      description: "Full source processing result for archive child export."
    })
  )
) {}

export declare namespace ArchiveExportProcessFileResult {
  /**
   * Encoded representation of {@link ArchiveExportProcessFileResult}.
   *
   * @see {@link ArchiveExportProcessFileResult} for the schema that checks fields such as `archiveExport` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly archiveExport: ArchiveExportResult.Encoded
    readonly engine: string
    readonly format: FileFormatFamily.Encoded
    readonly operationId: OperationId.Encoded
    readonly resultKind: "ArchiveExported"
    readonly sourceArtifactId: ArtifactId.Encoded
    readonly warnings: ReadonlyArray<string>
  }
}

/**
 * Full source processing result for intentional skips.
 *
 * **Example** (Read the reason of a skipped result)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { SkippedProcessFileResult } from "@beep/file-processing/Extraction/Extraction"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const result = SkippedProcessFileResult.make({
 *   engine: "beep-test",
 *   format: "Xls",
 *   operationId: Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`)),
 *   resultKind: "Skipped",
 *   skipReason: "FormatOutOfScope",
 *   sourceArtifactId: Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`)),
 *   warnings: []
 * })
 * result.skipReason // => "FormatOutOfScope"
 * ```
 *
 * @see {@link SkippedProcessFileResult.Encoded} for fields such as `engine` and `format`
 * @category models
 */
export class SkippedProcessFileResult extends S.Opaque<SkippedProcessFileResult, { readonly brand: unique symbol }>()(
  S.Struct({
    engine: S.String,
    format: FileFormatFamily,
    operationId: OperationId,
    resultKind: S.tag("Skipped"),
    skipReason: FileProcessingSkipReason,
    sourceArtifactId: ArtifactId,
    warnings: S.Array(S.String)
  }).pipe(
    $I.annotate("SkippedProcessFileResult", {
      description: "Full source processing result for intentional skips."
    })
  )
) {}

export declare namespace SkippedProcessFileResult {
  /**
   * Encoded representation of {@link SkippedProcessFileResult}.
   *
   * @see {@link SkippedProcessFileResult} for the schema that checks fields such as `engine` and `format`
   * @category models
   */
  export interface Encoded {
    readonly engine: string
    readonly format: FileFormatFamily.Encoded
    readonly operationId: OperationId.Encoded
    readonly resultKind: "Skipped"
    readonly skipReason: FileProcessingSkipReason.Encoded
    readonly sourceArtifactId: ArtifactId.Encoded
    readonly warnings: ReadonlyArray<string>
  }
}

/**
 * Runtime-neutral result for a full source processing operation.
 *
 * **Details**
 *
 * Branch on a result with `ProcessFileResult.match` or `ProcessFileResult.guards`, keyed by `resultKind`.
 *
 * **Example** (Decode a skipped result)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ProcessFileResult } from "@beep/file-processing/Extraction/Extraction"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const result = Effect.runSync(
 *   ProcessFileResult.decodeUnknownEffect({
 *     engine: "beep-test",
 *     format: "Xls",
 *     operationId: `operation:${hex}`,
 *     resultKind: "Skipped",
 *     skipReason: "FormatOutOfScope",
 *     sourceArtifactId: `artifact:${hex}`,
 *     warnings: []
 *   })
 * )
 * ProcessFileResult.guards.Skipped(result) // => true
 * ```
 *
 * @see {@link ProcessFileResult.Encoded} for the input alternatives including `ExtractedProcessFileResult.Encoded` and `ArchiveExportProcessFileResult.Encoded`
 * @category models
 */
export const ProcessFileResult = S.Union([
  ExtractedProcessFileResult,
  ArchiveExportProcessFileResult,
  SkippedProcessFileResult
]).pipe(
  S.toTaggedUnion("resultKind"),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  })),
  $I.annotate("ProcessFileResult", {
    description: "Runtime-neutral result for a full source processing operation."
  })
)

export type ProcessFileResult = typeof ProcessFileResult.Type

export declare namespace ProcessFileResult {
  /**
   * Encoded representation of {@link ProcessFileResult}.
   *
   * @see {@link ProcessFileResult} for the schema that distinguishes the cases including `ExtractedProcessFileResult.Encoded` and `ArchiveExportProcessFileResult.Encoded`
   * @category models
   */
  export type Encoded =
    | ExtractedProcessFileResult.Encoded
    | ArchiveExportProcessFileResult.Encoded
    | SkippedProcessFileResult.Encoded
}
