/**
 * File-processing manifest schemas: the rows of sources.jsonl, failures.jsonl and the child artifact files, the
 * coverage summary and the run manifest written to run.json.
 *
 * **Details**
 *
 * Each schema written to a file owns a `FromJson` codec that reads and writes one JSON document (or one JSONL line).
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { PosixPath } from "@beep/schema/PosixPath"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ArtifactId, ArtifactReference, ContentDigest, OperationId } from "../Artifact/Artifact.schema.ts"
import { FileProcessingOperationErrorReason } from "../Operation/Operation.errors.ts"
import { FileFormatFamily, FileProcessingSkipReason, SelectedStrategy } from "../Strategy/Strategy.schema.ts"
import { $I } from "../internal/identity.ts"
import { SourceProcessingStatus } from "./Extraction.schema.ts"

const jsonLineCodec = <Schema extends S.Constraint>(schema: Schema) =>
  S.fromJsonString(schema).pipe(
    withStatics((json) => ({
      decodeUnknownEffect: S.decodeUnknownEffect(json),
      encodeEffect: S.encodeEffect(json),
      encodeUnknownEffect: S.encodeUnknownEffect(json)
    }))
  )

/**
 * JSONL-safe succeeded source processing record emitted by the CLI proof.
 *
 * **Example** (Record a succeeded source)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, ContentDigest, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { SucceededSourceProcessingRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const record = SucceededSourceProcessingRecord.make({
 *   artifactId: Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`)),
 *   digest: Effect.runSync(ContentDigest.decodeUnknownEffect(`sha256:${hex}`)),
 *   engine: "beep-test",
 *   format: "Markdown",
 *   operationId: Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`)),
 *   relativePath: PosixPath.make("README.md"),
 *   sizeBytes: 11,
 *   status: "Succeeded",
 *   textPath: PosixPath.make("text/example.txt")
 * })
 * record.status // => "Succeeded"
 * ```
 *
 * @see {@link SucceededSourceProcessingRecord.Encoded} for fields such as `artifactId` and `digest`
 * @category models
 */
export class SucceededSourceProcessingRecord extends S.Opaque<
  SucceededSourceProcessingRecord,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    artifactId: ArtifactId,
    digest: ContentDigest,
    engine: S.optionalKey(S.String),
    format: FileFormatFamily,
    operationId: OperationId,
    relativePath: PosixPath,
    sizeBytes: S.Natural,
    status: S.tag("Succeeded"),
    textPath: S.optionalKey(PosixPath)
  }).pipe(
    $I.annotate("SucceededSourceProcessingRecord", {
      description: "JSONL-safe succeeded source processing record emitted by the CLI proof."
    })
  )
) {}

export declare namespace SucceededSourceProcessingRecord {
  /**
   * Encoded representation of {@link SucceededSourceProcessingRecord}.
   *
   * @see {@link SucceededSourceProcessingRecord} for the schema that checks fields such as `artifactId` and `digest`
   * @category models
   */
  export interface Encoded {
    readonly artifactId: ArtifactId.Encoded
    readonly digest: ContentDigest.Encoded
    readonly engine?: string
    readonly format: FileFormatFamily.Encoded
    readonly operationId: OperationId.Encoded
    readonly relativePath: string
    readonly sizeBytes: number
    readonly status: "Succeeded"
    readonly textPath?: string
  }
}

/**
 * JSONL-safe skipped source processing record emitted by the CLI proof.
 *
 * **Example** (Record a skipped source)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, ContentDigest, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { SkippedSourceProcessingRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const record = SkippedSourceProcessingRecord.make({
 *   artifactId: Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`)),
 *   digest: Effect.runSync(ContentDigest.decodeUnknownEffect(`sha256:${hex}`)),
 *   engine: "beep-test",
 *   format: "Xls",
 *   operationId: Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`)),
 *   relativePath: PosixPath.make("table.xls"),
 *   sizeBytes: 64,
 *   skipReason: "FormatOutOfScope",
 *   status: "Skipped"
 * })
 * record.skipReason // => "FormatOutOfScope"
 * ```
 *
 * @see {@link SkippedSourceProcessingRecord.Encoded} for fields such as `artifactId` and `digest`
 * @category models
 */
export class SkippedSourceProcessingRecord extends S.Opaque<
  SkippedSourceProcessingRecord,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    artifactId: ArtifactId,
    digest: ContentDigest,
    engine: S.optionalKey(S.String),
    format: FileFormatFamily,
    operationId: OperationId,
    relativePath: PosixPath,
    sizeBytes: S.Natural,
    skipReason: FileProcessingSkipReason,
    status: S.tag("Skipped")
  }).pipe(
    $I.annotate("SkippedSourceProcessingRecord", {
      description: "JSONL-safe skipped source processing record emitted by the CLI proof."
    })
  )
) {}

export declare namespace SkippedSourceProcessingRecord {
  /**
   * Encoded representation of {@link SkippedSourceProcessingRecord}.
   *
   * @see {@link SkippedSourceProcessingRecord} for the schema that checks fields such as `artifactId` and `digest`
   * @category models
   */
  export interface Encoded {
    readonly artifactId: ArtifactId.Encoded
    readonly digest: ContentDigest.Encoded
    readonly engine?: string
    readonly format: FileFormatFamily.Encoded
    readonly operationId: OperationId.Encoded
    readonly relativePath: string
    readonly sizeBytes: number
    readonly skipReason: FileProcessingSkipReason.Encoded
    readonly status: "Skipped"
  }
}

/**
 * JSONL-safe failed source processing record emitted by the CLI proof.
 *
 * **Example** (Record a failed source)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, ContentDigest, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { FailedSourceProcessingRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const record = FailedSourceProcessingRecord.make({
 *   artifactId: Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`)),
 *   digest: Effect.runSync(ContentDigest.decodeUnknownEffect(`sha256:${hex}`)),
 *   format: "Unknown",
 *   operationId: Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`)),
 *   relativePath: PosixPath.make("broken.bin"),
 *   sizeBytes: 0,
 *   status: "Failed"
 * })
 * record.status // => "Failed"
 * ```
 *
 * @see {@link FailedSourceProcessingRecord.Encoded} for fields such as `artifactId` and `digest`
 * @category models
 */
export class FailedSourceProcessingRecord extends S.Opaque<
  FailedSourceProcessingRecord,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    artifactId: ArtifactId,
    digest: ContentDigest,
    engine: S.optionalKey(S.String),
    format: FileFormatFamily,
    operationId: OperationId,
    relativePath: PosixPath,
    sizeBytes: S.Natural,
    status: S.tag("Failed")
  }).pipe(
    $I.annotate("FailedSourceProcessingRecord", {
      description: "JSONL-safe failed source processing record emitted by the CLI proof."
    })
  )
) {}

export declare namespace FailedSourceProcessingRecord {
  /**
   * Encoded representation of {@link FailedSourceProcessingRecord}.
   *
   * @see {@link FailedSourceProcessingRecord} for the schema that checks fields such as `artifactId` and `digest`
   * @category models
   */
  export interface Encoded {
    readonly artifactId: ArtifactId.Encoded
    readonly digest: ContentDigest.Encoded
    readonly engine?: string
    readonly format: FileFormatFamily.Encoded
    readonly operationId: OperationId.Encoded
    readonly relativePath: string
    readonly sizeBytes: number
    readonly status: "Failed"
  }
}

/**
 * JSONL-safe source processing record emitted by the CLI proof.
 *
 * **Details**
 *
 * One line of sources.jsonl, keyed by `status`. `FromJson` reads and writes the line.
 *
 * **Example** (Read one sources.jsonl line)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { SourceProcessingRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const line = `{
 *   "artifactId": "artifact:${hex}",
 *   "digest": "sha256:${hex}",
 *   "format": "Markdown",
 *   "operationId": "operation:${hex}",
 *   "relativePath": "README.md",
 *   "sizeBytes": 11,
 *   "status": "Succeeded"
 * }`
 * const record = Effect.runSync(SourceProcessingRecord.FromJson.decodeUnknownEffect(line))
 * SourceProcessingRecord.guards.Succeeded(record) // => true
 * ```
 *
 * @see {@link SourceProcessingRecord.Encoded} for the input alternatives including `SucceededSourceProcessingRecord.Encoded` and `SkippedSourceProcessingRecord.Encoded`
 * @category models
 */
export const SourceProcessingRecord = S.Union([
  SucceededSourceProcessingRecord,
  SkippedSourceProcessingRecord,
  FailedSourceProcessingRecord
]).pipe(
  S.toTaggedUnion("status"),
  withStatics((schema) => ({ FromJson: jsonLineCodec(schema) })),
  $I.annotate("SourceProcessingRecord", {
    description: "JSONL-safe source processing record emitted by the CLI proof."
  })
)

export type SourceProcessingRecord = typeof SourceProcessingRecord.Type

export declare namespace SourceProcessingRecord {
  /**
   * Encoded representation of {@link SourceProcessingRecord}.
   *
   * @see {@link SourceProcessingRecord} for the schema that distinguishes the cases including `SucceededSourceProcessingRecord.Encoded` and `SkippedSourceProcessingRecord.Encoded`
   * @category models
   */
  export type Encoded =
    | SucceededSourceProcessingRecord.Encoded
    | SkippedSourceProcessingRecord.Encoded
    | FailedSourceProcessingRecord.Encoded
}

/**
 * Machine-readable skipped or failed source reason emitted in failures.jsonl.
 *
 * **Details**
 *
 * Either a skip reason or an operation error reason; `EngineUnavailable` is a word of both.
 *
 * **Example** (Check failure reasons)
 *
 * ```ts
 * import { FileProcessingFailureReason } from "@beep/file-processing/Extraction/ExtractionManifest"
 *
 * FileProcessingFailureReason.is("FormatOutOfScope") // => true
 * FileProcessingFailureReason.is("UnsupportedFileFormat") // => true
 * FileProcessingFailureReason.is("format-out-of-scope") // => false
 * ```
 *
 * @see {@link FileProcessingFailureReason.Encoded} for the input alternatives `FileProcessingOperationErrorReason.Encoded` and `FileProcessingSkipReason.Encoded`
 * @category models
 */
export const FileProcessingFailureReason = S.Union([FileProcessingOperationErrorReason, FileProcessingSkipReason]).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  })),
  $I.annotate("FileProcessingFailureReason", {
    description: "Machine-readable skipped or failed source reason emitted in failures.jsonl."
  })
)

export type FileProcessingFailureReason = typeof FileProcessingFailureReason.Type

export declare namespace FileProcessingFailureReason {
  /**
   * Encoded representation of {@link FileProcessingFailureReason}.
   *
   * @see {@link FileProcessingFailureReason} for the schema that distinguishes the cases `FileProcessingOperationErrorReason.Encoded` and `FileProcessingSkipReason.Encoded`
   * @category models
   */
  export type Encoded = FileProcessingOperationErrorReason.Encoded | FileProcessingSkipReason.Encoded
}

/**
 * JSONL-safe sanitized skipped source record.
 *
 * **Example** (Record a skipped failure row)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { SkippedFileProcessingFailureRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const record = SkippedFileProcessingFailureRecord.make({
 *   artifactId: Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`)),
 *   format: "Xls",
 *   message: "XLS extraction is deferred in this run.",
 *   operationId: Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`)),
 *   reason: "FormatOutOfScope",
 *   relativePath: PosixPath.make("table.xls"),
 *   status: "Skipped"
 * })
 * record.reason // => "FormatOutOfScope"
 * ```
 *
 * @see {@link SkippedFileProcessingFailureRecord.Encoded} for fields such as `artifactId` and `engine`
 * @category models
 */
export class SkippedFileProcessingFailureRecord extends S.Opaque<
  SkippedFileProcessingFailureRecord,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    artifactId: ArtifactId,
    engine: S.optionalKey(S.String),
    format: S.optionalKey(FileFormatFamily),
    message: S.String,
    operationId: OperationId,
    reason: FileProcessingSkipReason,
    relativePath: PosixPath,
    status: S.tag("Skipped")
  }).pipe(
    $I.annotate("SkippedFileProcessingFailureRecord", {
      description: "JSONL-safe sanitized skipped source record."
    })
  )
) {}

export declare namespace SkippedFileProcessingFailureRecord {
  /**
   * Encoded representation of {@link SkippedFileProcessingFailureRecord}.
   *
   * @see {@link SkippedFileProcessingFailureRecord} for the schema that checks fields such as `artifactId` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly artifactId: ArtifactId.Encoded
    readonly engine?: string
    readonly format?: FileFormatFamily.Encoded
    readonly message: string
    readonly operationId: OperationId.Encoded
    readonly reason: FileProcessingSkipReason.Encoded
    readonly relativePath: string
    readonly status: "Skipped"
  }
}

/**
 * JSONL-safe sanitized hard failure source record.
 *
 * **Example** (Record a hard failure row)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ArtifactId, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { FailedFileProcessingFailureRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
 * import { PosixPath } from "@beep/schema/PosixPath"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const record = FailedFileProcessingFailureRecord.make({
 *   artifactId: Effect.runSync(ArtifactId.decodeUnknownEffect(`artifact:${hex}`)),
 *   format: "Unknown",
 *   message: "No engine could classify the source.",
 *   operationId: Effect.runSync(OperationId.decodeUnknownEffect(`operation:${hex}`)),
 *   reason: "UnsupportedFileFormat",
 *   relativePath: PosixPath.make("mystery.bin"),
 *   status: "Failed"
 * })
 * record.reason // => "UnsupportedFileFormat"
 * ```
 *
 * @see {@link FailedFileProcessingFailureRecord.Encoded} for fields such as `artifactId` and `engine`
 * @category models
 */
export class FailedFileProcessingFailureRecord extends S.Opaque<
  FailedFileProcessingFailureRecord,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    artifactId: ArtifactId,
    engine: S.optionalKey(S.String),
    format: S.optionalKey(FileFormatFamily),
    message: S.String,
    operationId: OperationId,
    reason: FileProcessingOperationErrorReason,
    relativePath: PosixPath,
    status: S.tag("Failed")
  }).pipe(
    $I.annotate("FailedFileProcessingFailureRecord", {
      description: "JSONL-safe sanitized hard failure source record."
    })
  )
) {}

export declare namespace FailedFileProcessingFailureRecord {
  /**
   * Encoded representation of {@link FailedFileProcessingFailureRecord}.
   *
   * @see {@link FailedFileProcessingFailureRecord} for the schema that checks fields such as `artifactId` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly artifactId: ArtifactId.Encoded
    readonly engine?: string
    readonly format?: FileFormatFamily.Encoded
    readonly message: string
    readonly operationId: OperationId.Encoded
    readonly reason: FileProcessingOperationErrorReason.Encoded
    readonly relativePath: string
    readonly status: "Failed"
  }
}

/**
 * JSONL-safe sanitized skipped or failed source record.
 *
 * **Details**
 *
 * One line of failures.jsonl, keyed by `status`. `FromJson` reads and writes the line.
 *
 * **Example** (Read one failures.jsonl line)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { FileProcessingFailureRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const line = `{
 *   "artifactId": "artifact:${hex}",
 *   "format": "Unknown",
 *   "message": "No engine could classify the source.",
 *   "operationId": "operation:${hex}",
 *   "reason": "UnsupportedFileFormat",
 *   "relativePath": "mystery.bin",
 *   "status": "Failed"
 * }`
 * const record = Effect.runSync(FileProcessingFailureRecord.FromJson.decodeUnknownEffect(line))
 * FileProcessingFailureRecord.guards.Failed(record) // => true
 * ```
 *
 * @see {@link FileProcessingFailureRecord.Encoded} for the input alternatives `SkippedFileProcessingFailureRecord.Encoded` and `FailedFileProcessingFailureRecord.Encoded`
 * @category models
 */
export const FileProcessingFailureRecord = S.Union([
  SkippedFileProcessingFailureRecord,
  FailedFileProcessingFailureRecord
]).pipe(
  S.toTaggedUnion("status"),
  withStatics((schema) => ({ FromJson: jsonLineCodec(schema) })),
  $I.annotate("FileProcessingFailureRecord", {
    description: "JSONL-safe sanitized skipped or failed source record."
  })
)

export type FileProcessingFailureRecord = typeof FileProcessingFailureRecord.Type

export declare namespace FileProcessingFailureRecord {
  /**
   * Encoded representation of {@link FileProcessingFailureRecord}.
   *
   * @see {@link FileProcessingFailureRecord} for the schema that distinguishes the cases `SkippedFileProcessingFailureRecord.Encoded` and `FailedFileProcessingFailureRecord.Encoded`
   * @category models
   */
  export type Encoded = SkippedFileProcessingFailureRecord.Encoded | FailedFileProcessingFailureRecord.Encoded
}

/**
 * JSONL-safe child artifact record emitted for archive exports.
 *
 * **Details**
 *
 * One line of the child artifact file of a source. `FromJson` reads and writes the line.
 *
 * **Example** (Read one child artifact line)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ChildArtifactRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
 *
 * const line = `{
 *   "child": {
 *     "id": "artifact:3a6eb0790f39ac87c94f3856b2dd2c5d110e6811602261a9a923d3bb23adc8b7",
 *     "relativePath": "children/message.txt",
 *     "sizeBytes": 29
 *   },
 *   "sourceArtifactId": "artifact:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * }`
 * const record = Effect.runSync(ChildArtifactRecord.FromJson.decodeUnknownEffect(line))
 * record.child.relativePath // => "children/message.txt"
 * ```
 *
 * @see {@link ChildArtifactRecord.Encoded} for the `child` and `sourceArtifactId` fields
 * @category models
 */
export class ChildArtifactRecord extends S.Opaque<ChildArtifactRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    child: ArtifactReference,
    sourceArtifactId: ArtifactId
  }).pipe(
    $I.annotate("ChildArtifactRecord", {
      description: "JSONL-safe child artifact record emitted for archive exports."
    })
  )
) {
  static readonly FromJson = jsonLineCodec(ChildArtifactRecord)
}

export declare namespace ChildArtifactRecord {
  /**
   * Encoded representation of {@link ChildArtifactRecord}.
   *
   * @see {@link ChildArtifactRecord} for the schema that checks the `child` and `sourceArtifactId` fields
   * @category models
   */
  export interface Encoded {
    readonly child: ArtifactReference.Encoded
    readonly sourceArtifactId: ArtifactId.Encoded
  }
}

/**
 * Aggregate processing coverage counts for the proof manifest.
 *
 * **Details**
 *
 * `byFormat` holds one count per status for every format family, so every family and every status is present.
 *
 * **Example** (Count an empty run)
 *
 * ```ts
 * import { FileProcessingCoverageSummary } from "@beep/file-processing/Extraction/ExtractionManifest"
 *
 * const counts = { Failed: 0, Skipped: 0, Succeeded: 0 }
 * const byFormat = {
 *   Doc: counts,
 *   Docm: counts,
 *   Docx: counts,
 *   Eml: counts,
 *   Html: counts,
 *   ImageMetadata: counts,
 *   Markdown: counts,
 *   Msg: counts,
 *   PdfTextLayer: counts,
 *   PlainText: counts,
 *   Pst: counts,
 *   Rtf: counts,
 *   Unknown: counts,
 *   Xhtml: counts,
 *   Xls: counts,
 *   Xlsx: counts
 * }
 * const summary = FileProcessingCoverageSummary.make({
 *   byFormat,
 *   failedCount: 0,
 *   skippedCount: 0,
 *   sourceCount: 0,
 *   succeededCount: 0,
 *   textArtifactCount: 0
 * })
 * summary.byFormat.Markdown.Succeeded // => 0
 * ```
 *
 * @see {@link FileProcessingCoverageSummary.Encoded} for fields such as `byFormat` and `failedCount`
 * @category models
 */
export class FileProcessingCoverageSummary extends S.Opaque<
  FileProcessingCoverageSummary,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    byFormat: S.Record(FileFormatFamily, S.Record(SourceProcessingStatus, S.Natural)),
    failedCount: S.Natural,
    skippedCount: S.Natural,
    sourceCount: S.Natural,
    succeededCount: S.Natural,
    textArtifactCount: S.Natural
  }).pipe(
    $I.annotate("FileProcessingCoverageSummary", {
      description: "Aggregate processing coverage counts for the proof manifest."
    })
  )
) {
  static readonly FromJson = jsonLineCodec(FileProcessingCoverageSummary)
}

export declare namespace FileProcessingCoverageSummary {
  /**
   * Encoded representation of {@link FileProcessingCoverageSummary}.
   *
   * @see {@link FileProcessingCoverageSummary} for the schema that checks fields such as `byFormat` and `failedCount`
   * @category models
   */
  export interface Encoded {
    readonly byFormat: R.ReadonlyRecord<
      FileFormatFamily.Encoded,
      R.ReadonlyRecord<SourceProcessingStatus.Encoded, number>
    >
    readonly failedCount: number
    readonly skippedCount: number
    readonly sourceCount: number
    readonly succeededCount: number
    readonly textArtifactCount: number
  }
}

/**
 * JSON-safe root manifest for a file-processing proof run.
 *
 * **Details**
 *
 * `manifestVersion` and `outputRoot` are fixed words of run.json: the format version and the root the run's paths
 * are relative to.
 *
 * **Example** (Make a run manifest)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import {
 *   FileProcessingCoverageSummary,
 *   ProcessRunManifest
 * } from "@beep/file-processing/Extraction/ExtractionManifest"
 *
 * const counts = { Failed: 0, Skipped: 0, Succeeded: 0 }
 * const byFormat = {
 *   Doc: counts,
 *   Docm: counts,
 *   Docx: counts,
 *   Eml: counts,
 *   Html: counts,
 *   ImageMetadata: counts,
 *   Markdown: counts,
 *   Msg: counts,
 *   PdfTextLayer: counts,
 *   PlainText: counts,
 *   Pst: counts,
 *   Rtf: counts,
 *   Unknown: counts,
 *   Xhtml: counts,
 *   Xls: counts,
 *   Xlsx: counts
 * }
 * const manifest = ProcessRunManifest.make({
 *   coverage: FileProcessingCoverageSummary.make({
 *     byFormat,
 *     failedCount: 0,
 *     skippedCount: 0,
 *     sourceCount: 0,
 *     succeededCount: 0,
 *     textArtifactCount: 0
 *   }),
 *   engine: "beep-test",
 *   manifestVersion: "beep.file-processing.run.v1",
 *   outputRoot: ".",
 *   runId: Effect.runSync(
 *     OperationId.decodeUnknownEffect("operation:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
 *   ),
 *   sourceRootLabel: "fixtures",
 *   strategies: []
 * })
 * manifest.outputRoot // => "."
 * ```
 *
 * @see {@link ProcessRunManifest.Encoded} for fields such as `coverage` and `engine`
 * @category models
 */
export class ProcessRunManifest extends S.Opaque<ProcessRunManifest, { readonly brand: unique symbol }>()(
  S.Struct({
    coverage: FileProcessingCoverageSummary,
    engine: S.String,
    // literal-case: the format version written into run.json, read by every consumer of the file
    manifestVersion: S.tag("beep.file-processing.run.v1"),
    // literal-case: a path written into run.json, not a word
    outputRoot: S.tag("."),
    runId: OperationId,
    sourceRootLabel: S.String,
    strategies: S.Array(SelectedStrategy)
  }).pipe(
    $I.annotate("ProcessRunManifest", {
      description: "JSON-safe root manifest for a file-processing proof run."
    })
  )
) {
  static readonly FromJson = jsonLineCodec(ProcessRunManifest)
}

export declare namespace ProcessRunManifest {
  /**
   * Encoded representation of {@link ProcessRunManifest}.
   *
   * @see {@link ProcessRunManifest} for the schema that checks fields such as `coverage` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly coverage: FileProcessingCoverageSummary.Encoded
    readonly engine: string
    readonly manifestVersion: "beep.file-processing.run.v1"
    readonly outputRoot: "."
    readonly runId: OperationId.Encoded
    readonly sourceRootLabel: string
    readonly strategies: ReadonlyArray<SelectedStrategy.Encoded>
  }
}
