/**
 * The libpff scaffold engine of the file-processing capability.
 *
 * **Details**
 *
 * The scaffold engine detects PST archives and, unless its synthetic proof path is switched on, reports archive
 * export as unavailable. The live engine is in the pffexport module.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { ArtifactReference } from "@beep/file-processing/Artifact/Artifact"
import { ArchiveExportResult } from "@beep/file-processing/Extraction/Extraction"
import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import { deriveArchiveChildArtifact } from "@beep/file-processing/Operation/OperationConstructors"
import { DetectionResult } from "@beep/file-processing/Operation/OperationSchema"
import type { FileProcessingEngineShape } from "@beep/file-processing/Service/FileProcessingService"
import { FileFormatFamily, FileProcessingEngineDescriptor } from "@beep/file-processing/Strategy/Strategy"
import { BoolKeyDefaultFalse } from "@beep/schema/SchemaUtils/withKeyDefaults"

import { LibpffErrorOptions, makeLibpffError } from "./Libpff.errors.ts"
import {
  LIBPFF_SCAFFOLD_ENGINE_UNAVAILABLE_MESSAGE,
  LIBPFF_SCAFFOLD_EXPORT_FAILED_MESSAGE,
  LIBPFF_SCAFFOLD_TIMEOUT_MESSAGE,
  LibpffOperationErrorWording,
  libpffOperationError
} from "./LibpffErrorTranslation.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * Descriptor of the libpff engine: it detects PST archives and exports their children.
 *
 * **Example** (Read the descriptor)
 *
 * ```ts
 * import { LibpffFileProcessingEngineDescriptor } from "@beep/libpff/Libpff"
 *
 * LibpffFileProcessingEngineDescriptor.engine // => "Libpff"
 * LibpffFileProcessingEngineDescriptor.supportedFormats // => ["Pst"]
 * ```
 *
 * @category constants
 */
export const LibpffFileProcessingEngineDescriptor = FileProcessingEngineDescriptor.make({
  capabilities: ["Detect", "ExportChildren"],
  engine: "Libpff",
  name: "libpff",
  supportedFormats: ["Pst"]
})

const scaffoldErrorWording = LibpffOperationErrorWording.make({
  engineUnavailableMessage: LIBPFF_SCAFFOLD_ENGINE_UNAVAILABLE_MESSAGE,
  exportFailedMessage: LIBPFF_SCAFFOLD_EXPORT_FAILED_MESSAGE,
  timeoutMessage: LIBPFF_SCAFFOLD_TIMEOUT_MESSAGE
})

/**
 * Configuration options for the libpff scaffold engine.
 *
 * **Example** (Switch on the synthetic export)
 *
 * ```ts
 * import { LibpffFileProcessingEngineOptions } from "@beep/libpff/Libpff"
 *
 * LibpffFileProcessingEngineOptions.make({}).syntheticExport // => false
 * LibpffFileProcessingEngineOptions.make({ syntheticExport: true }).syntheticExport // => true
 * ```
 *
 * @category models
 */
export class LibpffFileProcessingEngineOptions extends S.Opaque<
  LibpffFileProcessingEngineOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    syntheticExport: BoolKeyDefaultFalse.annotateKey({
      description: "Enables the proof-only synthetic export path instead of the default unavailable deferral."
    })
  }).pipe(
    $I.annotate("LibpffFileProcessingEngineOptions", {
      description: "Configuration options for the libpff scaffold engine."
    })
  )
) {}

export declare namespace LibpffFileProcessingEngineOptions {
  /**
   * Encoded representation of {@link LibpffFileProcessingEngineOptions}.
   *
   * @category models
   */
  export interface Encoded {
    readonly syntheticExport?: boolean
  }
}

/**
 * Make the libpff scaffold engine with its options.
 *
 * **Details**
 *
 * Detection reports a source with the `pst` extension as a PST archive with full confidence. Archive export fails
 * with `UnsupportedFileFormat` for any other format, with `EngineUnavailable` unless the synthetic export is on, and
 * otherwise returns one synthetic child. Direct text extraction is never offered.
 *
 * **Example** (Read the engine's descriptor)
 *
 * ```ts
 * import { LibpffFileProcessingEngineOptions, makeLibpffFileProcessingEngine } from "@beep/libpff/Libpff"
 *
 * makeLibpffFileProcessingEngine(LibpffFileProcessingEngineOptions.make({})).descriptor.name // => "libpff"
 * ```
 *
 * @category constructors
 */
export const makeLibpffFileProcessingEngine = (
  options: LibpffFileProcessingEngineOptions
): FileProcessingEngineShape => {
  const descriptor: FileProcessingEngineShape["descriptor"] = LibpffFileProcessingEngineDescriptor

  const detect: FileProcessingEngineShape["detect"] = Effect.fn("LibpffFileProcessingEngine.detect")(
    function* (operation): Effect.fn.Return<DetectionResult, FileProcessingOperationError> {
      const isPst = operation.source.extension === "pst"
      return DetectionResult.make({
        confidence: isPst ? 1 : 0,
        engine: LibpffFileProcessingEngineDescriptor.name,
        format: isPst ? "Pst" : "Unknown",
        operationId: operation.operationId,
        sourceArtifactId: operation.source.id
      })
    }
  )

  const exportArchive: FileProcessingEngineShape["exportArchive"] = Effect.fn(
    "LibpffFileProcessingEngine.exportArchive"
  )(function* (operation): Effect.fn.Return<ArchiveExportResult, FileProcessingOperationError, Digest.Digest> {
    if (!FileFormatFamily.is.Pst(operation.format)) {
      return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
        artifactId: operation.source.id,
        engine: LibpffFileProcessingEngineDescriptor.name,
        format: operation.format,
        message: `libpff only exports PST archives, not ${operation.format}.`,
        operationId: operation.operationId
      })
    }

    if (!options.syntheticExport) {
      return yield* libpffOperationError(operation, {
        error: makeLibpffError("EngineUnavailable", LibpffErrorOptions.make({})),
        wording: scaffoldErrorWording
      })
    }

    const { id: childArtifactId, relativePath: childRelativePath } = yield* deriveArchiveChildArtifact(
      operation,
      "children/synthetic-libpff-message.txt",
      { engine: LibpffFileProcessingEngineDescriptor.name, subject: "libpff" }
    )
    const child = ArtifactReference.make({
      id: childArtifactId,
      mediaType: "text/plain",
      relativePath: childRelativePath,
      sizeBytes: S.Natural.make(34)
    })

    return ArchiveExportResult.make({
      children: [child],
      engine: LibpffFileProcessingEngineDescriptor.name,
      operationId: operation.operationId,
      sourceArtifactId: operation.source.id,
      warnings: []
    })
  })

  const extract: FileProcessingEngineShape["extract"] = Effect.fn("LibpffFileProcessingEngine.extract")(
    function* (operation): Effect.fn.Return<never, FileProcessingOperationError> {
      return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
        artifactId: operation.source.id,
        engine: LibpffFileProcessingEngineDescriptor.name,
        format: operation.format,
        message: "libpff does not expose direct text extraction in the scaffold engine.",
        operationId: operation.operationId
      })
    }
  )

  return { descriptor, detect, exportArchive, extract }
}

/**
 * The libpff scaffold engine with its default options: detection on, archive export reported unavailable.
 *
 * **Example** (Read the default engine's descriptor)
 *
 * ```ts
 * import { LibpffFileProcessingEngine } from "@beep/libpff/Libpff"
 *
 * LibpffFileProcessingEngine.descriptor.engine // => "Libpff"
 * ```
 *
 * @category constants
 */
export const LibpffFileProcessingEngine: FileProcessingEngineShape = makeLibpffFileProcessingEngine(
  LibpffFileProcessingEngineOptions.make({})
)
