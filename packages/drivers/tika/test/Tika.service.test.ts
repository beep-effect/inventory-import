/**
 * The Tika scaffold engine reads text formats from the caller's text, returns metadata only for an image, defers
 * DOCX until a runtime is configured, and its schemas round-trip through their encoded shapes.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ArtifactLocator, SourceArtifact } from "@beep/file-processing/Artifact/Artifact"
import type { ExtractionResult } from "@beep/file-processing/Extraction/Extraction"
import type { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import type { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
import { decodeTestOperationIdentifiers } from "@beep/file-processing/test"
import { PosixPath } from "@beep/schema/PosixPath"
import { TikaFileProcessingEngine, TikaFileProcessingEngineDescriptor } from "@beep/tika/Tika"
import { TIKA_TEXT_SCAFFOLD_VERSION } from "@beep/tika/TikaConfig"
import { TikaError, TikaErrorOptions } from "@beep/tika/TikaError"

import { fcRuns } from "./support/fcRuns.ts"

const encodeTikaErrorOptions = S.encodeEffect(TikaErrorOptions)
const decodeTikaErrorOptions = S.decodeUnknownEffect(TikaErrorOptions)

/** A one-character text source with the given file ending, and the operation that extracts it as a format. */
const textOperation = Effect.fnUntraced(function* (input: {
  readonly extension: string
  readonly format: FileFormatFamily
}): Effect.fn.Return<ExtractFileOperation, S.SchemaError> {
  const { artifactId, digest, operationId } = yield* decodeTestOperationIdentifiers()
  const name = `fixture.${input.extension}`
  const relativePath = yield* S.decodeEffect(PosixPath)(name)

  return ExtractFileOperation.make({
    format: input.format,
    operationId,
    operationKind: "Extract",
    preference: { engine: "Tika" },
    source: SourceArtifact.make({
      digest,
      extension: input.extension,
      id: artifactId,
      locator: ArtifactLocator.make({ kind: "Synthetic", value: relativePath }),
      name,
      relativePath,
      sizeBytes: S.Natural.make(1),
      text: "a"
    })
  })
})

describe("@beep/tika", () => {
  it.effect(
    "pins the deterministic scaffold on text and image-metadata results",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | FileProcessingOperationError> {
      strictEqual(TIKA_TEXT_SCAFFOLD_VERSION, "text-scaffold/1")
      strictEqual(TikaFileProcessingEngineDescriptor.version, TIKA_TEXT_SCAFFOLD_VERSION)
      for (const input of [
        { extension: "txt", format: "PlainText" },
        { extension: "png", format: "ImageMetadata" }
      ] as const) {
        const operation = yield* textOperation(input)
        const result = yield* TikaFileProcessingEngine.extract(operation)
        strictEqual(result.engine, "apache-tika")
        strictEqual(result.engineVersion, TIKA_TEXT_SCAFFOLD_VERSION)
      }
    })
  )

  it.effect(
    "keeps Tika error encoded shapes byte-identical",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const empty = yield* encodeTikaErrorOptions(TikaErrorOptions.make({}))
      deepStrictEqual(empty, {})
      const withStatus = yield* encodeTikaErrorOptions(TikaErrorOptions.make({ statusCode: S.Natural.make(503) }))
      deepStrictEqual(withStatus, { statusCode: 503 })
      const timeoutError = TikaError.fromReason("Timeout", TikaErrorOptions.make({}))
      const timeout = yield* TikaError.encodeEffect(timeoutError)
      // The tag is checked by decoding it back; the fields by their encoded values.
      const timeoutDecoded = yield* TikaError.decodeUnknownEffect(timeout)
      assertTrue(TikaError.equivalence(timeoutDecoded, timeoutError))
      deepStrictEqual(Struct.omit(timeout, ["_tag"]), { reason: "Timeout" })
      const statusError = TikaError.fromReason(
        "ResponseStatus",
        TikaErrorOptions.make({ cause: "exit 1", statusCode: S.Natural.make(503) })
      )
      const status = yield* TikaError.encodeEffect(statusError)
      const statusDecoded = yield* TikaError.decodeUnknownEffect(status)
      assertTrue(TikaError.equivalence(statusDecoded, statusError))
      deepStrictEqual(Struct.omit(status, ["_tag"]), { cause: "exit 1", reason: "ResponseStatus", statusCode: 503 })
    })
  )

  it.effect.prop(
    "round-trips schema-derived extraction operation data and Tika errors through their encoded shapes",
    [
      Arbitrary.schema(SourceArtifact),
      Arbitrary.schema(ExtractFileOperation),
      Arbitrary.schema(TikaErrorOptions),
      Arbitrary.schema(TikaError)
    ],
    Effect.fnUntraced(function* ([sourceArtifact, extractFileOperation, options, error]): Effect.fn.Return<
      void,
      S.SchemaError
    > {
      const encodedSource = yield* SourceArtifact.encodeEffect(sourceArtifact)
      const decodedSource = yield* SourceArtifact.decodeUnknownEffect(encodedSource)
      const reencodedSource = yield* SourceArtifact.encodeEffect(decodedSource)
      deepStrictEqual(reencodedSource, encodedSource)

      const encodedOperation = yield* ExtractFileOperation.encodeEffect(extractFileOperation)
      const decodedOperation = yield* ExtractFileOperation.decodeUnknownEffect(encodedOperation)
      const reencodedOperation = yield* ExtractFileOperation.encodeEffect(decodedOperation)
      deepStrictEqual(reencodedOperation, encodedOperation)

      const encodedOptions = yield* encodeTikaErrorOptions(options)
      const decodedOptions = yield* decodeTikaErrorOptions(encodedOptions)
      const reencodedOptions = yield* encodeTikaErrorOptions(decodedOptions)
      deepStrictEqual(reencodedOptions, encodedOptions)

      const encodedError = yield* TikaError.encodeEffect(error)
      const decodedError = yield* TikaError.decodeUnknownEffect(encodedError)
      const reencodedError = yield* TikaError.encodeEffect(decodedError)
      deepStrictEqual(reencodedError, encodedError)
    }),
    { arbitrary: fcRuns(25) }
  )

  it.effect(
    "extracts text for a text fixture",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | FileProcessingOperationError> {
      const operation = yield* textOperation({ extension: "txt", format: "PlainText" })
      const result = yield* TikaFileProcessingEngine.extract(operation)

      strictEqual(result.text, "a")
      strictEqual(result.engine, "apache-tika")
    })
  )

  it.effect(
    "defers DOCX extraction behind an operation-level error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const operation = yield* textOperation({ extension: "docx", format: "Docx" })
      const error = yield* TikaFileProcessingEngine.extract(operation).pipe(Effect.flip)

      strictEqual(error.reason, "EngineUnavailable")
    })
  )
})
