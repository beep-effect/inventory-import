/**
 * Synthetic file-processing fixtures and test engine.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { ArtifactId, ArtifactReference, ContentDigest, OperationId } from "./Artifact/Artifact.schema.ts"
import { ArchiveExportResult, ExtractionResult } from "./Extraction/Extraction.schema.ts"
import { FileProcessingOperationError } from "./Operation/Operation.errors.ts"
import type { DetectFileOperation, ExportArchiveOperation, ExtractFileOperation } from "./Operation/Operation.schema.ts"
import { DetectionResult } from "./Operation/Operation.schema.ts"
import { deriveArchiveChildArtifact } from "./Operation/OperationConstructors.ts"
import type { FileProcessingEngineShape } from "./Service/FileProcessingService.ts"
import {
  FileFormatFamily,
  FileProcessingEngineDescriptor,
  classifyFormatFromExtension
} from "./Strategy/Strategy.schema.ts"

/**
 * Synthetic engine descriptor used by tests and proof fixtures.
 *
 * **Example** (Check PST support)
 *
 * ```ts
 * import { TestFileProcessingEngineDescriptor } from "@beep/file-processing/test"
 *
 * TestFileProcessingEngineDescriptor.supportsFormat("Pst") // => true
 * TestFileProcessingEngineDescriptor.supportsFormat("Xlsx") // => false
 * ```
 *
 * @category constants
 */
export const TestFileProcessingEngineDescriptor = FileProcessingEngineDescriptor.make({
  capabilities: ["Detect", "ExtractText", "ExtractMetadata", "ExportChildren"],
  engine: "Test",
  name: "beep-test-file-processing-engine",
  supportedFormats: ["Html", "ImageMetadata", "Markdown", "PlainText", "Pst", "Rtf", "Doc", "Docx", "PdfTextLayer"],
  version: "0.0.0"
})

const testIdentifierHex = "3a6eb0790f39ac87c94f3856b2dd2c5d110e6811602261a9a923d3bb23adc8b7"

/**
 * Decode the canonical synthetic artifact, digest, and operation identifiers shared by driver test fixtures.
 *
 * **Details**
 *
 * Fails with a `SchemaError` only if the fixed fixture identifiers stop matching their schemas.
 *
 * **Example** (Decode the synthetic identifiers)
 *
 * ```ts
 * import { decodeTestOperationIdentifiers } from "@beep/file-processing/test"
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * const identifiers = await Effect.runPromise(decodeTestOperationIdentifiers())
 * Str.startsWith("sha256:")(identifiers.digest) // => true
 * ```
 *
 * @category programs
 */
export const decodeTestOperationIdentifiers = Effect.fn("FileProcessingTest.decodeTestOperationIdentifiers")(
  function* (): Effect.fn.Return<
    { readonly artifactId: ArtifactId; readonly digest: ContentDigest; readonly operationId: OperationId },
    S.SchemaError
  > {
    const artifactId = yield* ArtifactId.decodeEffect(`artifact:${testIdentifierHex}`)
    const digest = yield* ContentDigest.decodeEffect(`sha256:${testIdentifierHex}`)
    const operationId = yield* OperationId.decodeEffect(`operation:${testIdentifierHex}`)
    return { artifactId, digest, operationId }
  }
)

const isDeferredFormat = (format: FileFormatFamily): boolean =>
  FileFormatFamily.is.Docm(format) ||
  FileFormatFamily.is.Xls(format) ||
  FileFormatFamily.is.Xlsx(format) ||
  FileFormatFamily.is.Unknown(format)

/**
 * Synthetic file-processing engine for generated fixtures.
 *
 * **Details**
 *
 * `detect` classifies by extension, `exportArchive` exports one synthetic child from a PST archive and refuses any
 * other format, and `extract` returns the source's own text (or a fixed placeholder) and defers DOCM, XLS, XLSX and
 * unknown formats.
 *
 * **Example** (Read the engine family)
 *
 * ```ts
 * import { TestFileProcessingEngine } from "@beep/file-processing/test"
 *
 * TestFileProcessingEngine.descriptor.engine // => "Test"
 * ```
 *
 * @category constants
 */
export const TestFileProcessingEngine: FileProcessingEngineShape = {
  descriptor: TestFileProcessingEngineDescriptor,
  detect: Effect.fn("TestFileProcessingEngine.detect")(function* (
    operation: DetectFileOperation
  ): Effect.fn.Return<DetectionResult, FileProcessingOperationError> {
    return DetectionResult.make({
      confidence: 1,
      engine: TestFileProcessingEngineDescriptor.name,
      format: classifyFormatFromExtension(operation.source.extension),
      operationId: operation.operationId,
      sourceArtifactId: operation.source.id
    })
  }),
  exportArchive: Effect.fn("TestFileProcessingEngine.exportArchive")(function* (
    operation: ExportArchiveOperation
  ): Effect.fn.Return<ArchiveExportResult, FileProcessingOperationError, Digest.Digest> {
    if (!FileFormatFamily.is.Pst(operation.format)) {
      return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
        artifactId: operation.source.id,
        format: operation.format,
        message: `Synthetic export only supports PST archives, not ${operation.format}.`,
        operationId: operation.operationId
      })
    }

    const { id: childArtifactId, relativePath: childRelativePath } = yield* deriveArchiveChildArtifact(
      operation,
      "children/synthetic-message.txt",
      { subject: "Synthetic" }
    )
    const child = ArtifactReference.make({
      id: childArtifactId,
      mediaType: "text/plain",
      relativePath: childRelativePath,
      sizeBytes: S.Natural.make(29)
    })

    return ArchiveExportResult.make({
      children: [child],
      engine: TestFileProcessingEngineDescriptor.name,
      operationId: operation.operationId,
      sourceArtifactId: operation.source.id,
      warnings: []
    })
  }),
  extract: Effect.fn("TestFileProcessingEngine.extract")(function* (
    operation: ExtractFileOperation
  ): Effect.fn.Return<ExtractionResult, FileProcessingOperationError> {
    const sourceText = operation.source.text
    const text = P.isString(sourceText) ? sourceText : "synthetic extraction"
    if (isDeferredFormat(operation.format)) {
      return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
        artifactId: operation.source.id,
        format: operation.format,
        message: `Synthetic extraction intentionally defers ${operation.format}.`,
        operationId: operation.operationId
      })
    }

    return ExtractionResult.make({
      engine: TestFileProcessingEngineDescriptor.name,
      format: operation.format,
      metadata: {},
      operationId: operation.operationId,
      sourceArtifactId: operation.source.id,
      text,
      warnings: []
    })
  })
}
