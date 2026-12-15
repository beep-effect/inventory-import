/**
 * Runtime-neutral file-processing service contracts and the programs that call them.
 *
 * **Details**
 *
 * A driver implements {@link FileProcessingEngineShape}; a runtime builds {@link FileProcessingService} from its
 * engines with the layer of the file-processing layer module.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Digest from "effect/crypto/Digest"

import type { ArchiveExportResult, ExtractionResult, ProcessFileResult } from "../Extraction/Extraction.schema.ts"
import type { FileProcessingFailureRecord, SourceProcessingRecord } from "../Extraction/ExtractionManifest.schema.ts"
import type { FileProcessingOperationError } from "../Operation/Operation.errors.ts"
import type {
  DetectFileOperation,
  DetectionResult,
  ExportArchiveOperation,
  ExtractFileOperation,
  ProcessFileOperation
} from "../Operation/Operation.schema.ts"
import type { FileProcessingEngineDescriptor } from "../Strategy/Strategy.schema.ts"
import { $I } from "../internal/identity.ts"

/**
 * Runtime-neutral file-processing engine shape implemented by drivers.
 *
 * **Details**
 *
 * `descriptor` says which engine family, capabilities and formats the engine offers; the service picks engines by
 * it. `exportArchive` needs a `Digest` to name the child artifacts it writes.
 *
 * **Example** (Name an engine method)
 *
 * ```ts
 * import type { FileProcessingEngineShape } from "@beep/file-processing/Service/FileProcessingService"
 *
 * const method: keyof FileProcessingEngineShape = "detect"
 * method // => "detect"
 * ```
 *
 * @category services
 */
export interface FileProcessingEngineShape {
  readonly descriptor: FileProcessingEngineDescriptor
  readonly detect: (operation: DetectFileOperation) => Effect.Effect<DetectionResult, FileProcessingOperationError>
  readonly exportArchive: (
    operation: ExportArchiveOperation
  ) => Effect.Effect<ArchiveExportResult, FileProcessingOperationError, Digest.Digest>
  readonly extract: (operation: ExtractFileOperation) => Effect.Effect<ExtractionResult, FileProcessingOperationError>
}

/**
 * Service contract exposed by the file-processing capability.
 *
 * **Example** (Name a service method)
 *
 * ```ts
 * import type { FileProcessingServiceShape } from "@beep/file-processing/Service/FileProcessingService"
 *
 * const method: keyof FileProcessingServiceShape = "process"
 * method // => "process"
 * ```
 *
 * @category services
 */
export interface FileProcessingServiceShape {
  readonly detect: (operation: DetectFileOperation) => Effect.Effect<DetectionResult, FileProcessingOperationError>
  readonly exportArchive: (
    operation: ExportArchiveOperation
  ) => Effect.Effect<ArchiveExportResult, FileProcessingOperationError>
  readonly extract: (operation: ExtractFileOperation) => Effect.Effect<ExtractionResult, FileProcessingOperationError>
  readonly process: (operation: ProcessFileOperation) => Effect.Effect<ProcessFileResult, FileProcessingOperationError>
}

/**
 * File-processing service: detect, extract, export and process source artifacts with the engines a runtime has.
 *
 * **Example** (Provide the service with the test engine)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { makeFileProcessingServiceLayer } from "@beep/file-processing/Service/FileProcessingLayer"
 * import { FileProcessingService } from "@beep/file-processing/Service/FileProcessingService"
 * import { TestFileProcessingEngine } from "@beep/file-processing/test"
 *
 * const program = FileProcessingService.pipe(Effect.map((service) => typeof service.process))
 * const layer = makeFileProcessingServiceLayer([TestFileProcessingEngine]).pipe(
 *   Layer.provideMerge(Digest.layerWebCrypto)
 * )
 * await Effect.runPromise(program.pipe(Effect.provide(layer))) // => "function"
 * ```
 *
 * @category services
 */
export class FileProcessingService extends Context.Service<FileProcessingService, FileProcessingServiceShape>()(
  $I.id("FileProcessingService")
) {}

/**
 * Fold per-source processing outcomes into their source and failure records.
 *
 * **Details**
 *
 * Every outcome gives its source record; only the outcomes with a failure give a failure record. Order is kept.
 *
 * **Example** (Collect no outcomes)
 *
 * ```ts
 * import { collectSourceOutcomeRecords } from "@beep/file-processing/Service/FileProcessingService"
 *
 * const records = collectSourceOutcomeRecords([])
 * records.sourceRecords.length // => 0
 * records.failureRecords.length // => 0
 * ```
 *
 * @category combinators
 */
export const collectSourceOutcomeRecords = (
  outcomes: ReadonlyArray<{
    readonly failure: O.Option<FileProcessingFailureRecord>
    readonly sourceRecord: SourceProcessingRecord
  }>
): {
  readonly failureRecords: ReadonlyArray<FileProcessingFailureRecord>
  readonly sourceRecords: ReadonlyArray<SourceProcessingRecord>
} => ({
  failureRecords: A.flatMap(outcomes, (outcome) => O.toArray(outcome.failure)),
  sourceRecords: A.map(outcomes, (outcome) => outcome.sourceRecord)
})

/**
 * Detect a source artifact with the configured service.
 *
 * **Details**
 *
 * Delegates detection to the engine the operation's preference selects and fails through the operation error
 * channel.
 *
 * **Example** (Detect a markdown file)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { DetectFileOperation } from "@beep/file-processing/Operation/OperationSchema"
 * import { makeFileProcessingServiceLayer } from "@beep/file-processing/Service/FileProcessingLayer"
 * import { detectFile } from "@beep/file-processing/Service/FileProcessingService"
 * import { TestFileProcessingEngine } from "@beep/file-processing/test"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const program = DetectFileOperation.decodeUnknownEffect({
 *   operationId: `operation:${hex}`,
 *   operationKind: "Detect",
 *   preference: { engine: "Test" },
 *   source: {
 *     digest: `sha256:${hex}`,
 *     extension: "md",
 *     id: `artifact:${hex}`,
 *     locator: { kind: "Synthetic", value: "README.md" },
 *     name: "README.md",
 *     relativePath: "README.md",
 *     sizeBytes: 5,
 *     text: "hello"
 *   }
 * }).pipe(
 *   Effect.flatMap(detectFile),
 *   Effect.map((result) => result.format)
 * )
 * const layer = makeFileProcessingServiceLayer([TestFileProcessingEngine]).pipe(
 *   Layer.provideMerge(Digest.layerWebCrypto)
 * )
 * await Effect.runPromise(program.pipe(Effect.provide(layer))) // => "Markdown"
 * ```
 *
 * @category programs
 */
export const detectFile = Effect.fn("FileProcessing.detectFile")(function* (
  operation: DetectFileOperation
): Effect.fn.Return<DetectionResult, FileProcessingOperationError, FileProcessingService> {
  const service = yield* FileProcessingService
  return yield* service.detect(operation)
})

/**
 * Extract text and metadata from a source artifact with the configured service.
 *
 * **Details**
 *
 * Delegates extraction to the engine the operation's preference selects and fails through the operation error
 * channel.
 *
 * **Example** (Extract a plain-text file)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
 * import { makeFileProcessingServiceLayer } from "@beep/file-processing/Service/FileProcessingLayer"
 * import { extractFile } from "@beep/file-processing/Service/FileProcessingService"
 * import { TestFileProcessingEngine } from "@beep/file-processing/test"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const program = ExtractFileOperation.decodeUnknownEffect({
 *   format: "PlainText",
 *   operationId: `operation:${hex}`,
 *   operationKind: "Extract",
 *   preference: { engine: "Test" },
 *   source: {
 *     digest: `sha256:${hex}`,
 *     extension: "txt",
 *     id: `artifact:${hex}`,
 *     locator: { kind: "Synthetic", value: "note.txt" },
 *     name: "note.txt",
 *     relativePath: "note.txt",
 *     sizeBytes: 5,
 *     text: "hello"
 *   }
 * }).pipe(
 *   Effect.flatMap(extractFile),
 *   Effect.map((result) => result.text)
 * )
 * const layer = makeFileProcessingServiceLayer([TestFileProcessingEngine]).pipe(
 *   Layer.provideMerge(Digest.layerWebCrypto)
 * )
 * await Effect.runPromise(program.pipe(Effect.provide(layer))) // => "hello"
 * ```
 *
 * @category programs
 */
export const extractFile = Effect.fn("FileProcessing.extractFile")(function* (
  operation: ExtractFileOperation
): Effect.fn.Return<ExtractionResult, FileProcessingOperationError, FileProcessingService> {
  const service = yield* FileProcessingService
  return yield* service.extract(operation)
})

/**
 * Export child artifacts from an archive source with the configured service.
 *
 * **Details**
 *
 * Delegates the export to the engine the operation's preference selects and fails through the operation error
 * channel.
 *
 * **Example** (Export the children of a PST archive)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"
 * import { makeFileProcessingServiceLayer } from "@beep/file-processing/Service/FileProcessingLayer"
 * import { exportArchive } from "@beep/file-processing/Service/FileProcessingService"
 * import { TestFileProcessingEngine } from "@beep/file-processing/test"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const program = ExportArchiveOperation.decodeUnknownEffect({
 *   format: "Pst",
 *   operationId: `operation:${hex}`,
 *   operationKind: "ExportArchive",
 *   preference: { engine: "Test" },
 *   source: {
 *     digest: `sha256:${hex}`,
 *     extension: "pst",
 *     id: `artifact:${hex}`,
 *     locator: { kind: "Synthetic", value: "mailbox.pst" },
 *     name: "mailbox.pst",
 *     relativePath: "mailbox.pst",
 *     sizeBytes: 128
 *   }
 * }).pipe(
 *   Effect.flatMap(exportArchive),
 *   Effect.map((result) => result.children.length)
 * )
 * const layer = makeFileProcessingServiceLayer([TestFileProcessingEngine]).pipe(
 *   Layer.provideMerge(Digest.layerWebCrypto)
 * )
 * await Effect.runPromise(program.pipe(Effect.provide(layer))) // => 1
 * ```
 *
 * @category programs
 */
export const exportArchive = Effect.fn("FileProcessing.exportArchive")(function* (
  operation: ExportArchiveOperation
): Effect.fn.Return<ArchiveExportResult, FileProcessingOperationError, FileProcessingService> {
  const service = yield* FileProcessingService
  return yield* service.exportArchive(operation)
})

/**
 * Process a source artifact with the configured service.
 *
 * **Details**
 *
 * Detects the source, then extracts it or, for an archive whose children were asked for, exports them; an archive
 * whose children were not asked for comes back skipped.
 *
 * **Example** (Process a plain-text file)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { ProcessFileOperation } from "@beep/file-processing/Operation/OperationSchema"
 * import { makeFileProcessingServiceLayer } from "@beep/file-processing/Service/FileProcessingLayer"
 * import { processFile } from "@beep/file-processing/Service/FileProcessingService"
 * import { TestFileProcessingEngine } from "@beep/file-processing/test"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const program = ProcessFileOperation.decodeUnknownEffect({
 *   exportChildren: false,
 *   operationId: `operation:${hex}`,
 *   operationKind: "Process",
 *   preference: { engine: "Test" },
 *   source: {
 *     digest: `sha256:${hex}`,
 *     extension: "txt",
 *     id: `artifact:${hex}`,
 *     locator: { kind: "Synthetic", value: "note.txt" },
 *     name: "note.txt",
 *     relativePath: "note.txt",
 *     sizeBytes: 5,
 *     text: "hello"
 *   }
 * }).pipe(
 *   Effect.flatMap(processFile),
 *   Effect.map((result) => result.resultKind)
 * )
 * const layer = makeFileProcessingServiceLayer([TestFileProcessingEngine]).pipe(
 *   Layer.provideMerge(Digest.layerWebCrypto)
 * )
 * await Effect.runPromise(program.pipe(Effect.provide(layer))) // => "Extracted"
 * ```
 *
 * @category programs
 */
export const processFile = Effect.fn("FileProcessing.processFile")(function* (
  operation: ProcessFileOperation
): Effect.fn.Return<ProcessFileResult, FileProcessingOperationError, FileProcessingService> {
  const service = yield* FileProcessingService
  return yield* service.process(operation)
})
