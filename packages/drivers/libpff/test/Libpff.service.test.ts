/**
 * The libpff schemas round-trip through their encoded shapes, and the scaffold engine defers archive export or emits
 * one synthetic child when it is asked to.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import {
  ArtifactId,
  ArtifactLocator,
  ContentDigest,
  OperationId,
  SourceArtifact
} from "@beep/file-processing/Artifact/Artifact"
import type { ArchiveExportResult } from "@beep/file-processing/Extraction/Extraction"
import type { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"
import { StrategyPreference } from "@beep/file-processing/Strategy/Strategy"
import {
  LibpffFileProcessingEngine,
  LibpffFileProcessingEngineOptions,
  makeLibpffFileProcessingEngine
} from "@beep/libpff/Libpff"
import { LibpffError, LibpffErrorOptions } from "@beep/libpff/LibpffError"
import { PffexportMessageRecord } from "@beep/libpff/LibpffMessages"
import { PffexportEngineConfig } from "@beep/libpff/LibpffPffexport"
import { PosixPath } from "@beep/schema/PosixPath"
import { UnknownValue } from "@beep/schema/Wire"

import { fcRuns } from "./support/fcRuns.ts"

const TestServices = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)

const encodePffexportEngineConfig = S.encodeEffect(PffexportEngineConfig)
const decodePffexportEngineConfig = S.decodeUnknownEffect(PffexportEngineConfig)
const encodeLibpffFileProcessingEngineOptions = S.encodeEffect(LibpffFileProcessingEngineOptions)
const decodeLibpffFileProcessingEngineOptions = S.decodeUnknownEffect(LibpffFileProcessingEngineOptions)
const encodePffexportMessageRecord = S.encodeEffect(PffexportMessageRecord)
const decodePffexportMessageRecord = S.decodeUnknownEffect(PffexportMessageRecord)

const fixtureHex = "3a6eb0790f39ac87c94f3856b2dd2c5d110e6811602261a9a923d3bb23adc8b7"

const fixtureOperation = Effect.fnUntraced(function* (): Effect.fn.Return<ExportArchiveOperation, S.SchemaError> {
  const artifactId = yield* S.decodeEffect(ArtifactId)(`artifact:${fixtureHex}`)
  const digest = yield* S.decodeEffect(ContentDigest)(`sha256:${fixtureHex}`)
  const operationId = yield* S.decodeEffect(OperationId)(`operation:${fixtureHex}`)
  const relativePath = yield* S.decodeEffect(PosixPath)("mailbox.pst")

  return ExportArchiveOperation.make({
    format: "Pst",
    operationId,
    operationKind: "ExportArchive",
    preference: StrategyPreference.make({ engine: "Libpff" }),
    source: SourceArtifact.make({
      digest,
      extension: "pst",
      id: artifactId,
      locator: ArtifactLocator.make({ kind: "Synthetic", value: relativePath }),
      name: "mailbox.pst",
      relativePath,
      sizeBytes: S.Natural.make(4)
    })
  })
})

describe("@beep/libpff", () => {
  it.effect.prop(
    "round-trips schema-derived archive operation data through file-processing schemas",
    [Arbitrary.schema(SourceArtifact), Arbitrary.schema(ExportArchiveOperation)],
    Effect.fnUntraced(function* ([sourceArtifact, exportOperation]): Effect.fn.Return<void, S.SchemaError> {
      const encodedSourceArtifact = yield* SourceArtifact.encodeEffect(sourceArtifact)
      const decodedSourceArtifact = yield* SourceArtifact.decodeUnknownEffect(encodedSourceArtifact)
      const reencodedSourceArtifact = yield* SourceArtifact.encodeEffect(decodedSourceArtifact)
      deepStrictEqual(reencodedSourceArtifact, encodedSourceArtifact)

      const encodedExportOperation = yield* ExportArchiveOperation.encodeEffect(exportOperation)
      const decodedExportOperation = yield* ExportArchiveOperation.decodeUnknownEffect(encodedExportOperation)
      const reencodedExportOperation = yield* ExportArchiveOperation.encodeEffect(decodedExportOperation)
      deepStrictEqual(reencodedExportOperation, encodedExportOperation)
    }),
    { arbitrary: fcRuns(25) }
  )

  it.effect.prop(
    "round-trips libpff-owned schema-derived data through encoded shapes",
    [
      Arbitrary.schema(PffexportEngineConfig),
      Arbitrary.schema(LibpffFileProcessingEngineOptions),
      Arbitrary.schema(LibpffError),
      Arbitrary.schema(PffexportMessageRecord)
    ],
    Effect.fnUntraced(function* ([config, options, error, record]): Effect.fn.Return<void, S.SchemaError> {
      const encodedConfig = yield* encodePffexportEngineConfig(config)
      const decodedConfig = yield* decodePffexportEngineConfig(encodedConfig)
      const reencodedConfig = yield* encodePffexportEngineConfig(decodedConfig)
      deepStrictEqual(reencodedConfig, encodedConfig)

      const encodedOptions = yield* encodeLibpffFileProcessingEngineOptions(options)
      const decodedOptions = yield* decodeLibpffFileProcessingEngineOptions(encodedOptions)
      const reencodedOptions = yield* encodeLibpffFileProcessingEngineOptions(decodedOptions)
      deepStrictEqual(reencodedOptions, encodedOptions)

      const encodedError = yield* LibpffError.encodeEffect(error)
      const decodedError = yield* LibpffError.decodeUnknownEffect(encodedError)
      const reencodedError = yield* LibpffError.encodeEffect(decodedError)
      deepStrictEqual(reencodedError, encodedError)

      const encodedRecord = yield* encodePffexportMessageRecord(record)
      const decodedRecord = yield* decodePffexportMessageRecord(encodedRecord)
      const reencodedRecord = yield* encodePffexportMessageRecord(decodedRecord)
      deepStrictEqual(reencodedRecord, encodedRecord)
    }),
    { arbitrary: fcRuns(25) }
  )

  it.effect(
    "preserves encoded libpff shapes for schema-owned defaults and option fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const config = PffexportEngineConfig.make({ exportRoot: "/tmp/pst-out" })
      const errorWithoutContext = LibpffError.fromReason("Timeout", LibpffErrorOptions.make({}))
      const errorWithContext = LibpffError.fromReason(
        "Process",
        LibpffErrorOptions.make({ cause: "pffexport failed", exitCode: S.Natural.make(2) })
      )

      const encodedConfig = yield* encodePffexportEngineConfig(config)
      deepStrictEqual(encodedConfig, {
        existingExportPolicy: "Fail",
        exportFormat: "text",
        exportMode: "items",
        exportRoot: "/tmp/pst-out",
        pffexportPath: "pffexport",
        systemdRunPath: "systemd-run"
      })
      const encodedWithoutContext = yield* LibpffError.encodeEffect(errorWithoutContext)
      const jsonWithoutContext = yield* UnknownValue.FromJson.encodeEffect(encodedWithoutContext)
      strictEqual(jsonWithoutContext, '{"_tag":"LibpffError","reason":"Timeout"}')
      const encodedWithContext = yield* LibpffError.encodeEffect(errorWithContext)
      const jsonWithContext = yield* UnknownValue.FromJson.encodeEffect(encodedWithContext)
      strictEqual(jsonWithContext, '{"_tag":"LibpffError","cause":"pffexport failed","exitCode":2,"reason":"Process"}')
    })
  )

  layer(TestServices)("maps unavailable libpff runtime to an operation-level deferral", (it) => {
    it.effect(
      "maps unavailable libpff runtime to an operation-level deferral",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ArchiveExportResult, Digest.Digest> {
        const operation = yield* fixtureOperation()
        const error: FileProcessingOperationError = yield* LibpffFileProcessingEngine.exportArchive(operation).pipe(
          Effect.flip
        )

        strictEqual(error.reason, "EngineUnavailable")
      })
    )
  })

  layer(TestServices)("can emit synthetic child artifacts for proof fixtures", (it) => {
    it.effect(
      "can emit synthetic child artifacts for proof fixtures",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError | FileProcessingOperationError,
        Digest.Digest
      > {
        const engine = makeLibpffFileProcessingEngine(LibpffFileProcessingEngineOptions.make({ syntheticExport: true }))
        const operation = yield* fixtureOperation()
        const result = yield* engine.exportArchive(operation)

        expect(result.children).toHaveLength(1)
        expect(O.map(A.head(result.children), (child) => child.id)).not.toStrictEqual(O.some(operation.source.id))
        strictEqual(result.engine, "libpff")
      })
    )
  })
})
