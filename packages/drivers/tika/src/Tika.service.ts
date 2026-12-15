/**
 * The Tika scaffold engine of the file-processing capability.
 *
 * **Details**
 *
 * The scaffold engine needs no Tika runtime. It detects formats from the source's extension and media type, reads
 * the text formats it can decode itself, and reports the formats that need a real Tika runtime as unavailable. The
 * live engines are in the server and tika-app modules.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { ExtractionResult } from "@beep/file-processing/Extraction/Extraction"
import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import type { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import { DetectionResult } from "@beep/file-processing/Operation/OperationSchema"
import type { FileProcessingEngineShape } from "@beep/file-processing/Service/FileProcessingService"
import {
  classifySourceFormat,
  FileFormatFamily,
  FileProcessingEngineDescriptor
} from "@beep/file-processing/Strategy/Strategy"
import { getSomesStruct } from "@beep/utils/Option"

import { TIKA_ENGINE_NAME, TIKA_TEXT_SCAFFOLD_VERSION } from "./Tika.config.ts"
import type { TikaError } from "./Tika.errors.ts"
import { makeTikaError, TikaErrorOptions } from "./Tika.errors.ts"
import {
  TIKA_SCAFFOLD_ENGINE_UNAVAILABLE_MESSAGE,
  tikaOperationError,
  TikaOperationErrorWording
} from "./TikaErrorTranslation.rules.ts"

/**
 * Descriptor of the Tika engine: it detects formats and extracts text and metadata from office, web, mail, PDF and
 * image files.
 *
 * **Example** (Read the descriptor)
 *
 * ```ts
 * import { TikaFileProcessingEngineDescriptor } from "@beep/tika/Tika"
 *
 * TikaFileProcessingEngineDescriptor.engine // => "Tika"
 * TikaFileProcessingEngineDescriptor.name // => "apache-tika"
 * ```
 *
 * @category constants
 */
export const TikaFileProcessingEngineDescriptor = FileProcessingEngineDescriptor.make({
  capabilities: ["Detect", "ExtractText", "ExtractMetadata"],
  engine: "Tika",
  version: TIKA_TEXT_SCAFFOLD_VERSION,
  name: TIKA_ENGINE_NAME,
  supportedFormats: [
    "Doc",
    "Docx",
    "Docm",
    "Rtf",
    "Html",
    "Xhtml",
    "PdfTextLayer",
    "Eml",
    "Msg",
    "PlainText",
    "Markdown",
    "ImageMetadata",
    "Xls",
    "Xlsx"
  ]
})

const textExtractionFormats: ReadonlyArray<FileFormatFamily> = ["Html", "Xhtml", "Markdown", "PlainText"]
const deferredExtractionFormats: ReadonlyArray<FileFormatFamily> = ["Doc", "Docx", "Rtf", "PdfTextLayer"]
const outOfScopeFormats: ReadonlyArray<FileFormatFamily> = ["Docm", "Xls", "Xlsx"]

const scaffoldWording = TikaOperationErrorWording.make({
  engineUnavailableMessage: TIKA_SCAFFOLD_ENGINE_UNAVAILABLE_MESSAGE
})

const textDecoder = new TextDecoder()

const decodeSourceBytes = (bytes: O.Option<Uint8Array>): Effect.Effect<string, TikaError> =>
  O.match(bytes, {
    onNone: () =>
      Effect.fail(makeTikaError("EngineUnavailable", TikaErrorOptions.make({ cause: "source bytes unavailable" }))),
    onSome: (present) =>
      Effect.try({
        try: () => textDecoder.decode(present),
        catch: () => makeTikaError("ResponseDecoding", TikaErrorOptions.make({}))
      })
  })

const decodeSourceText = (operation: ExtractFileOperation): Effect.Effect<string, TikaError> =>
  O.match(O.fromUndefinedOr(operation.source.text), {
    onNone: () => decodeSourceBytes(O.fromUndefinedOr(operation.source.bytes)),
    onSome: Effect.succeed
  })

const unsupported = (input: {
  readonly message: string
  readonly operation: ExtractFileOperation
}): FileProcessingOperationError =>
  FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
    artifactId: input.operation.source.id,
    engine: TikaFileProcessingEngineDescriptor.name,
    format: input.operation.format,
    message: input.message,
    operationId: input.operation.operationId
  })

/**
 * Make the Tika scaffold engine.
 *
 * **Details**
 *
 * Detection classifies the source from its extension, then its media type, with confidence 0.95. Extraction reads
 * HTML, XHTML, Markdown and plain text from the caller's text or bytes; returns metadata only for an image; reports
 * DOC, DOCX, RTF and PDF as unavailable until a Tika runtime is configured; and refuses DOCM, XLS and XLSX as out of
 * scope. Archive export is never offered.
 *
 * **Example** (Read the engine's descriptor)
 *
 * ```ts
 * import { makeTikaFileProcessingEngine } from "@beep/tika/Tika"
 *
 * makeTikaFileProcessingEngine().descriptor.name // => "apache-tika"
 * ```
 *
 * @category constructors
 */
export const makeTikaFileProcessingEngine = (): FileProcessingEngineShape => {
  const descriptor: FileProcessingEngineShape["descriptor"] = TikaFileProcessingEngineDescriptor

  const detect: FileProcessingEngineShape["detect"] = Effect.fn("TikaFileProcessingEngine.detect")(
    function* (operation): Effect.fn.Return<DetectionResult, FileProcessingOperationError> {
      return DetectionResult.make({
        confidence: 0.95,
        engine: TikaFileProcessingEngineDescriptor.name,
        format: classifySourceFormat(operation.source.extension, operation.source.mediaType),
        operationId: operation.operationId,
        sourceArtifactId: operation.source.id,
        ...getSomesStruct({ mediaType: O.fromUndefinedOr(operation.source.mediaType) })
      })
    }
  )

  const exportArchive: FileProcessingEngineShape["exportArchive"] = Effect.fn("TikaFileProcessingEngine.exportArchive")(
    function* (operation): Effect.fn.Return<never, FileProcessingOperationError> {
      return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
        artifactId: operation.source.id,
        engine: TikaFileProcessingEngineDescriptor.name,
        format: operation.format,
        message: "Tika does not export archive children in the P1 proof.",
        operationId: operation.operationId
      })
    }
  )

  const extract: FileProcessingEngineShape["extract"] = Effect.fn("TikaFileProcessingEngine.extract")(
    function* (operation): Effect.fn.Return<ExtractionResult, FileProcessingOperationError> {
      if (A.contains(outOfScopeFormats, operation.format)) {
        return yield* unsupported({
          message: `${operation.format} is classified deterministically but deep extraction is out of scope for V1.`,
          operation
        })
      }

      if (FileFormatFamily.is.ImageMetadata(operation.format)) {
        return ExtractionResult.make({
          engineVersion: TIKA_TEXT_SCAFFOLD_VERSION,
          engine: TikaFileProcessingEngineDescriptor.name,
          format: operation.format,
          metadata: {
            "beep.processing": "metadata-only"
          },
          operationId: operation.operationId,
          sourceArtifactId: operation.source.id,
          warnings: []
        })
      }

      if (A.contains(deferredExtractionFormats, operation.format)) {
        return yield* tikaOperationError(operation, {
          error: makeTikaError("EngineUnavailable", TikaErrorOptions.make({})),
          wording: scaffoldWording
        })
      }

      if (!A.contains(textExtractionFormats, operation.format)) {
        return yield* unsupported({
          message: `Tika extraction does not support ${operation.format} in the P1 proof.`,
          operation
        })
      }

      const text = yield* decodeSourceText(operation).pipe(
        Effect.mapError((error) => tikaOperationError(operation, { error, wording: scaffoldWording }))
      )

      return ExtractionResult.make({
        engineVersion: TIKA_TEXT_SCAFFOLD_VERSION,
        engine: TikaFileProcessingEngineDescriptor.name,
        format: operation.format,
        metadata: {},
        operationId: operation.operationId,
        sourceArtifactId: operation.source.id,
        text,
        warnings: []
      })
    }
  )

  return { descriptor, detect, exportArchive, extract }
}

/**
 * The Tika scaffold engine, which needs no Tika runtime.
 *
 * **Example** (Read the default engine's descriptor)
 *
 * ```ts
 * import { TikaFileProcessingEngine } from "@beep/tika/Tika"
 *
 * TikaFileProcessingEngine.descriptor.engine // => "Tika"
 * ```
 *
 * @category constants
 */
export const TikaFileProcessingEngine: FileProcessingEngineShape = makeTikaFileProcessingEngine()
