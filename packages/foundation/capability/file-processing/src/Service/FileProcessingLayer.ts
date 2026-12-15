/**
 * Runtime-neutral file-processing service layer construction.
 *
 * **Details**
 *
 * The layer picks, for each operation, the first engine whose descriptor matches the operation's engine preference
 * and offers the capability and format the step needs. Processing detects with each matching engine in turn and
 * stops at the first that recognizes the format.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Digest from "effect/crypto/Digest"

import type { ArchiveExportResult, ExtractionResult, ProcessFileResult } from "../Extraction/Extraction.schema.ts"
import {
  ArchiveExportProcessFileResult,
  ExtractedProcessFileResult,
  SkippedProcessFileResult
} from "../Extraction/Extraction.schema.ts"
import { FileProcessingOperationError } from "../Operation/Operation.errors.ts"
import type { DetectionResult, ProcessFileOperation } from "../Operation/Operation.schema.ts"
import { DetectFileOperation, ExportArchiveOperation, ExtractFileOperation } from "../Operation/Operation.schema.ts"
import type { FileProcessingCapability, FileProcessingEngineFamily } from "../Strategy/Strategy.schema.ts"
import { FileFormatFamily } from "../Strategy/Strategy.schema.ts"
import type { FileProcessingEngineShape, FileProcessingServiceShape } from "./FileProcessingService.ts"
import { FileProcessingService } from "./FileProcessingService.ts"

type Detected = readonly [FileProcessingEngineShape, DetectionResult]

interface EngineQuery {
  readonly engines: ReadonlyArray<FileProcessingEngineShape>
  readonly preferredEngine: FileProcessingEngineFamily
  readonly capability: O.Option<FileProcessingCapability>
  readonly format: O.Option<FileFormatFamily>
}

interface DetectionRound {
  readonly candidates: ReadonlyArray<FileProcessingEngineShape>
  readonly operation: ProcessFileOperation
  readonly last: O.Option<Detected>
}

interface ProcessStep {
  readonly engines: ReadonlyArray<FileProcessingEngineShape>
  readonly digest: Context.Context<Digest.Digest>
  readonly operation: ProcessFileOperation
  readonly detected: Detected
}

const knownFormat = (format: O.Option<FileFormatFamily>): { readonly format?: FileFormatFamily } =>
  O.match(format, { onNone: () => ({}), onSome: (value) => ({ format: value }) })

const materializedBudget = (operation: ProcessFileOperation): Pick<ProcessFileOperation, "maxMaterializedBytes"> =>
  O.match(O.fromUndefinedOr(operation.maxMaterializedBytes), {
    onNone: () => ({}),
    onSome: (maxMaterializedBytes) => ({ maxMaterializedBytes })
  })

const offeredBy =
  (query: EngineQuery) =>
  (engine: FileProcessingEngineShape): boolean =>
    engine.descriptor.matchesPreference(query.preferredEngine) &&
    O.match(query.capability, {
      onNone: () => true,
      onSome: (capability) => engine.descriptor.supportsCapability(capability)
    }) &&
    O.match(query.format, { onNone: () => true, onSome: (format) => engine.descriptor.supportsFormat(format) })

const selectEngine = (query: EngineQuery): Effect.Effect<FileProcessingEngineShape, FileProcessingOperationError> =>
  pipe(
    A.findFirst(query.engines, offeredBy(query)),
    Effect.fromOption(() =>
      FileProcessingOperationError.fromReason("EngineUnavailable", {
        message: `No file-processing engine is available for preference "${query.preferredEngine}".`,
        ...knownFormat(query.format)
      })
    )
  )

const anyEngine = (input: {
  readonly engines: ReadonlyArray<FileProcessingEngineShape>
  readonly preferredEngine: FileProcessingEngineFamily
}): EngineQuery => ({
  engines: input.engines,
  preferredEngine: input.preferredEngine,
  capability: O.none(),
  format: O.none()
})

const noDetectionEngine = (operation: ProcessFileOperation): Effect.Effect<never, FileProcessingOperationError> =>
  Effect.fail(
    FileProcessingOperationError.fromReason("EngineUnavailable", {
      message: `No file-processing detection engine is available for preference "${operation.preference.engine}".`
    })
  )

const detectInTurn: (round: DetectionRound) => Effect.Effect<Detected, FileProcessingOperationError> =
  Effect.fnUntraced(function* (round: DetectionRound): Effect.fn.Return<Detected, FileProcessingOperationError> {
    if (!A.isReadonlyArrayNonEmpty(round.candidates)) {
      return yield* O.match(round.last, {
        onNone: () => noDetectionEngine(round.operation),
        onSome: (detected) => Effect.succeed(detected)
      })
    }
    const engine = A.headNonEmpty(round.candidates)
    const detectOperation = DetectFileOperation.make({
      operationId: round.operation.operationId,
      operationKind: "Detect",
      preference: round.operation.preference,
      source: round.operation.source
    })
    const detected = yield* engine.detect(detectOperation)
    if (!FileFormatFamily.is.Unknown(detected.format)) {
      return [engine, detected]
    }
    return yield* detectInTurn({
      candidates: A.tailNonEmpty(round.candidates),
      operation: round.operation,
      last: O.some<Detected>([engine, detected])
    })
  })

const detectWithAvailableEngine = (input: {
  readonly engines: ReadonlyArray<FileProcessingEngineShape>
  readonly operation: ProcessFileOperation
}): Effect.Effect<Detected, FileProcessingOperationError> =>
  detectInTurn({
    candidates: A.filter(
      input.engines,
      (engine) =>
        engine.descriptor.matchesPreference(input.operation.preference.engine) &&
        engine.descriptor.supportsCapability("Detect")
    ),
    operation: input.operation,
    last: O.none()
  })

const skipArchive = (step: ProcessStep): ProcessFileResult => {
  const [detectionEngine, detected] = step.detected
  return SkippedProcessFileResult.make({
    engine: detectionEngine.descriptor.name,
    format: detected.format,
    operationId: step.operation.operationId,
    resultKind: "Skipped",
    skipReason: "OperationNotRequired",
    sourceArtifactId: step.operation.source.id,
    warnings: ["Archive export was not requested for this source."]
  })
}

const exportArchiveChildren = Effect.fnUntraced(function* (
  step: ProcessStep
): Effect.fn.Return<ProcessFileResult, FileProcessingOperationError> {
  const [, detected] = step.detected
  const archiveEngine = yield* selectEngine({
    engines: step.engines,
    preferredEngine: step.operation.preference.engine,
    capability: O.some<FileProcessingCapability>("ExportChildren"),
    format: O.some(detected.format)
  })
  const exportOperation = ExportArchiveOperation.make({
    format: detected.format,
    operationId: step.operation.operationId,
    operationKind: "ExportArchive",
    preference: step.operation.preference,
    source: step.operation.source,
    ...materializedBudget(step.operation)
  })
  const archiveExport = yield* archiveEngine.exportArchive(exportOperation).pipe(Effect.provideContext(step.digest))
  return ArchiveExportProcessFileResult.make({
    archiveExport,
    engine: archiveEngine.descriptor.name,
    format: detected.format,
    operationId: step.operation.operationId,
    resultKind: "ArchiveExported",
    sourceArtifactId: step.operation.source.id,
    warnings: archiveExport.warnings
  })
})

const extractDetected = Effect.fnUntraced(function* (
  step: ProcessStep
): Effect.fn.Return<ProcessFileResult, FileProcessingOperationError> {
  const [, detected] = step.detected
  const extractionEngine = yield* selectEngine({
    engines: step.engines,
    preferredEngine: step.operation.preference.engine,
    capability: O.some(FileFormatFamily.processCapability(detected.format)),
    format: O.some(detected.format)
  })
  const extractOperation = ExtractFileOperation.make({
    format: detected.format,
    operationId: step.operation.operationId,
    operationKind: "Extract",
    preference: step.operation.preference,
    source: step.operation.source,
    ...materializedBudget(step.operation)
  })
  const extraction = yield* extractionEngine.extract(extractOperation)
  return ExtractedProcessFileResult.make({
    engine: extractionEngine.descriptor.name,
    extraction,
    format: extraction.format,
    operationId: step.operation.operationId,
    resultKind: "Extracted",
    sourceArtifactId: step.operation.source.id,
    warnings: extraction.warnings
  })
})

const processDetected = (step: ProcessStep): Effect.Effect<ProcessFileResult, FileProcessingOperationError> => {
  const [, detected] = step.detected
  if (!FileFormatFamily.is.Pst(detected.format)) {
    return extractDetected(step)
  }
  return step.operation.exportChildren ? exportArchiveChildren(step) : Effect.succeed(skipArchive(step))
}

const makeService = Effect.fnUntraced(function* (
  engines: ReadonlyArray<FileProcessingEngineShape>
): Effect.fn.Return<FileProcessingServiceShape, never, Digest.Digest> {
  const digest = yield* Effect.context<Digest.Digest>()

  const detect: FileProcessingServiceShape["detect"] = Effect.fn("FileProcessingService.detect")(function* (
    operation: DetectFileOperation
  ): Effect.fn.Return<DetectionResult, FileProcessingOperationError> {
    const engine = yield* selectEngine(anyEngine({ engines, preferredEngine: operation.preference.engine }))
    return yield* engine.detect(operation)
  })

  const exportArchive: FileProcessingServiceShape["exportArchive"] = Effect.fn("FileProcessingService.exportArchive")(
    function* (operation: ExportArchiveOperation): Effect.fn.Return<ArchiveExportResult, FileProcessingOperationError> {
      const engine = yield* selectEngine(anyEngine({ engines, preferredEngine: operation.preference.engine }))
      return yield* engine.exportArchive(operation).pipe(Effect.provideContext(digest))
    }
  )

  const extract: FileProcessingServiceShape["extract"] = Effect.fn("FileProcessingService.extract")(function* (
    operation: ExtractFileOperation
  ): Effect.fn.Return<ExtractionResult, FileProcessingOperationError> {
    const engine = yield* selectEngine(anyEngine({ engines, preferredEngine: operation.preference.engine }))
    return yield* engine.extract(operation)
  })

  const process: FileProcessingServiceShape["process"] = Effect.fn("FileProcessingService.process")(function* (
    operation: ProcessFileOperation
  ): Effect.fn.Return<ProcessFileResult, FileProcessingOperationError> {
    const detected = yield* detectWithAvailableEngine({ engines, operation })
    return yield* processDetected({ engines, digest, operation, detected })
  })

  return FileProcessingService.of({ detect, exportArchive, extract, process })
})

/**
 * Build a runtime-neutral file-processing service layer from concrete drivers.
 *
 * **Details**
 *
 * `engines` are the driver engines this runtime has, in the order they are tried. The layer needs a `Digest`, which
 * archive exports use to name child artifacts.
 *
 * **Example** (Build the layer from the test engine)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { makeFileProcessingServiceLayer } from "@beep/file-processing/Service/FileProcessingLayer"
 * import { FileProcessingService } from "@beep/file-processing/Service/FileProcessingService"
 * import { TestFileProcessingEngine } from "@beep/file-processing/test"
 *
 * const program = FileProcessingService.pipe(Effect.map((service) => typeof service.detect))
 * const layer = makeFileProcessingServiceLayer([TestFileProcessingEngine]).pipe(
 *   Layer.provideMerge(Digest.layerWebCrypto)
 * )
 * await Effect.runPromise(program.pipe(Effect.provide(layer))) // => "function"
 * ```
 *
 * @category layers
 */
export const makeFileProcessingServiceLayer = (
  engines: ReadonlyArray<FileProcessingEngineShape>
): Layer.Layer<FileProcessingService, never, Digest.Digest> => Layer.effect(FileProcessingService, makeService(engines))
