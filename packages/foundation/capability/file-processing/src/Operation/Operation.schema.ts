/**
 * Operation schemas for runtime-neutral file processing engines.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MimeType } from "@beep/schema/MimeType"

import { ArtifactId, OperationId, SourceArtifact } from "../Artifact/Artifact.schema.ts"
import { FileFormatFamily, StrategyPreference } from "../Strategy/Strategy.schema.ts"
import { $I } from "../internal/identity.ts"

/**
 * Runtime-neutral request to detect a source artifact format.
 *
 * **Example** (Decode a detect request)
 *
 * ```ts
 * import { DetectFileOperation } from "@beep/file-processing/Operation/OperationSchema"
 * import * as Effect from "effect/Effect"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const operation = await Effect.runPromise(
 *   DetectFileOperation.decodeUnknownEffect({
 *     operationId: `operation:${hex}`,
 *     operationKind: "Detect",
 *     preference: { engine: "Auto" },
 *     source: {
 *       digest: `sha256:${hex}`,
 *       id: `artifact:${hex}`,
 *       locator: { kind: "Synthetic", value: "README.md" },
 *       name: "README.md",
 *       relativePath: "README.md",
 *       sizeBytes: 0
 *     }
 *   })
 * )
 * operation.operationKind // => "Detect"
 * ```
 *
 * @see {@link DetectFileOperation.Encoded} for fields such as `operationId` and `operationKind`
 * @category models
 */
export class DetectFileOperation extends S.Opaque<DetectFileOperation, { readonly brand: unique symbol }>()(
  S.Struct({
    operationId: OperationId,
    operationKind: S.tag("Detect"),
    preference: StrategyPreference,
    source: SourceArtifact
  }).pipe(
    $I.annotate("DetectFileOperation", {
      description: "Runtime-neutral request to detect a source artifact format."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace DetectFileOperation {
  /**
   * Encoded representation of {@link DetectFileOperation}.
   *
   * @see {@link DetectFileOperation} for the schema that checks fields such as `operationId` and `operationKind`
   * @category models
   */
  export interface Encoded {
    readonly operationId: OperationId.Encoded
    readonly operationKind: "Detect"
    readonly preference: StrategyPreference.Encoded
    readonly source: SourceArtifact.Encoded
  }
}

/**
 * Detected format for a source artifact.
 *
 * **Example** (Make a detection result)
 *
 * ```ts
 * import { ArtifactId, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { DetectionResult } from "@beep/file-processing/Operation/OperationSchema"
 * import * as Effect from "effect/Effect"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const ids = await Effect.runPromise(
 *   Effect.all(
 *     {
 *       operationId: OperationId.decodeUnknownEffect(`operation:${hex}`),
 *       sourceArtifactId: ArtifactId.decodeUnknownEffect(`artifact:${hex}`)
 *     },
 *     { concurrency: 1 }
 *   )
 * )
 * DetectionResult.make({ ...ids, engine: "apache-tika", format: "Docx" }).format // => "Docx"
 * ```
 *
 * @see {@link DetectionResult.Encoded} for fields such as `confidence` and `engine`
 * @category models
 */
export class DetectionResult extends S.Opaque<DetectionResult, { readonly brand: unique symbol }>()(
  S.Struct({
    confidence: S.optionalKey(S.Finite),
    engine: S.String,
    format: FileFormatFamily,
    mediaType: S.optionalKey(MimeType),
    operationId: OperationId,
    sourceArtifactId: ArtifactId
  }).pipe(
    $I.annotate("DetectionResult", {
      description: "Detected format for a source artifact."
    })
  )
) {}

export declare namespace DetectionResult {
  /**
   * Encoded representation of {@link DetectionResult}.
   *
   * @see {@link DetectionResult} for the schema that checks fields such as `confidence` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly confidence?: number
    readonly engine: string
    readonly format: FileFormatFamily.Encoded
    readonly mediaType?: string
    readonly operationId: OperationId.Encoded
    readonly sourceArtifactId: ArtifactId.Encoded
  }
}

/**
 * Runtime-neutral request to extract text and metadata from a source artifact.
 *
 * **Example** (Decode an extract request)
 *
 * ```ts
 * import { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
 * import * as Effect from "effect/Effect"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const operation = await Effect.runPromise(
 *   ExtractFileOperation.decodeUnknownEffect({
 *     format: "PlainText",
 *     operationId: `operation:${hex}`,
 *     operationKind: "Extract",
 *     preference: { engine: "Test" },
 *     source: {
 *       digest: `sha256:${hex}`,
 *       extension: "txt",
 *       id: `artifact:${hex}`,
 *       locator: { kind: "Memory", value: "notes.txt" },
 *       name: "notes.txt",
 *       relativePath: "notes.txt",
 *       sizeBytes: 5,
 *       text: "hello"
 *     }
 *   })
 * )
 * operation.format // => "PlainText"
 * ```
 *
 * @see {@link ExtractFileOperation.Encoded} for fields such as `format` and `maxMaterializedBytes`
 * @category models
 */
export class ExtractFileOperation extends S.Opaque<ExtractFileOperation, { readonly brand: unique symbol }>()(
  S.Struct({
    format: FileFormatFamily,
    maxMaterializedBytes: S.optionalKey(S.Finite),
    operationId: OperationId,
    operationKind: S.tag("Extract"),
    preference: StrategyPreference,
    source: SourceArtifact
  }).pipe(
    $I.annotate("ExtractFileOperation", {
      description: "Runtime-neutral request to extract text and metadata from a source artifact."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ExtractFileOperation {
  /**
   * Encoded representation of {@link ExtractFileOperation}.
   *
   * @see {@link ExtractFileOperation} for the schema that checks fields such as `format` and `maxMaterializedBytes`
   * @category models
   */
  export interface Encoded {
    readonly format: FileFormatFamily.Encoded
    readonly maxMaterializedBytes?: number
    readonly operationId: OperationId.Encoded
    readonly operationKind: "Extract"
    readonly preference: StrategyPreference.Encoded
    readonly source: SourceArtifact.Encoded
  }
}

/**
 * Runtime-neutral request to export child artifacts from an archive source.
 *
 * **Example** (Decode an archive export request)
 *
 * ```ts
 * import { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"
 * import * as Effect from "effect/Effect"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const operation = await Effect.runPromise(
 *   ExportArchiveOperation.decodeUnknownEffect({
 *     format: "Pst",
 *     operationId: `operation:${hex}`,
 *     operationKind: "ExportArchive",
 *     preference: { engine: "Libpff" },
 *     source: {
 *       digest: `sha256:${hex}`,
 *       extension: "pst",
 *       id: `artifact:${hex}`,
 *       locator: { kind: "Synthetic", value: "mailbox.pst" },
 *       name: "mailbox.pst",
 *       relativePath: "mailbox.pst",
 *       sizeBytes: 128
 *     }
 *   })
 * )
 * operation.preference.engine // => "Libpff"
 * ```
 *
 * @see {@link ExportArchiveOperation.Encoded} for fields such as `format` and `maxMaterializedBytes`
 * @category models
 */
export class ExportArchiveOperation extends S.Opaque<ExportArchiveOperation, { readonly brand: unique symbol }>()(
  S.Struct({
    format: FileFormatFamily,
    maxMaterializedBytes: S.optionalKey(S.Finite),
    operationId: OperationId,
    operationKind: S.tag("ExportArchive"),
    preference: StrategyPreference,
    source: SourceArtifact
  }).pipe(
    $I.annotate("ExportArchiveOperation", {
      description: "Runtime-neutral request to export child artifacts from an archive source."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ExportArchiveOperation {
  /**
   * Encoded representation of {@link ExportArchiveOperation}.
   *
   * @see {@link ExportArchiveOperation} for the schema that checks fields such as `format` and `maxMaterializedBytes`
   * @category models
   */
  export interface Encoded {
    readonly format: FileFormatFamily.Encoded
    readonly maxMaterializedBytes?: number
    readonly operationId: OperationId.Encoded
    readonly operationKind: "ExportArchive"
    readonly preference: StrategyPreference.Encoded
    readonly source: SourceArtifact.Encoded
  }
}

/**
 * Runtime-neutral request to run the minimum file-processing vertical slice for one source.
 *
 * **Example** (Decode a process request)
 *
 * ```ts
 * import { ProcessFileOperation } from "@beep/file-processing/Operation/OperationSchema"
 * import * as Effect from "effect/Effect"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const operation = await Effect.runPromise(
 *   ProcessFileOperation.decodeUnknownEffect({
 *     exportChildren: false,
 *     operationId: `operation:${hex}`,
 *     operationKind: "Process",
 *     preference: { engine: "Auto" },
 *     source: {
 *       digest: `sha256:${hex}`,
 *       extension: "md",
 *       id: `artifact:${hex}`,
 *       locator: { kind: "File", value: "docs/README.md" },
 *       name: "README.md",
 *       relativePath: "docs/README.md",
 *       sizeBytes: 11
 *     }
 *   })
 * )
 * operation.exportChildren // => false
 * ```
 *
 * @see {@link ProcessFileOperation.Encoded} for fields such as `exportChildren` and `maxMaterializedBytes`
 * @category models
 */
export class ProcessFileOperation extends S.Opaque<ProcessFileOperation, { readonly brand: unique symbol }>()(
  S.Struct({
    exportChildren: S.Boolean,
    maxMaterializedBytes: S.optionalKey(S.Finite),
    operationId: OperationId,
    operationKind: S.tag("Process"),
    preference: StrategyPreference,
    source: SourceArtifact
  }).pipe(
    $I.annotate("ProcessFileOperation", {
      description: "Runtime-neutral request to run the minimum file-processing vertical slice for one source."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ProcessFileOperation {
  /**
   * Encoded representation of {@link ProcessFileOperation}.
   *
   * @see {@link ProcessFileOperation} for the schema that checks fields such as `exportChildren` and `maxMaterializedBytes`
   * @category models
   */
  export interface Encoded {
    readonly exportChildren: boolean
    readonly maxMaterializedBytes?: number
    readonly operationId: OperationId.Encoded
    readonly operationKind: "Process"
    readonly preference: StrategyPreference.Encoded
    readonly source: SourceArtifact.Encoded
  }
}
