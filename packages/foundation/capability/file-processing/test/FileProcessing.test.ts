/**
 * The file-processing schemas round-trip, its JSON codecs write what they read, formats classify, and the service
 * layer detects, extracts and exports through the test engine.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertInclude, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { ArtifactId, ContentDigest, OperationId, SourceArtifact } from "@beep/file-processing/Artifact/Artifact"
import { deriveArtifactId } from "@beep/file-processing/Artifact/ArtifactConstructors"
import { ProcessFileResult, TextSpan } from "@beep/file-processing/Extraction/Extraction"
import {
  encodeChildArtifactRecordJson,
  encodeFileProcessingCoverageSummaryJson,
  encodeFileProcessingFailureRecordJson,
  encodeProcessRunManifestJson,
  encodeSourceProcessingRecordJson
} from "@beep/file-processing/Extraction/ExtractionCodec"
import {
  ChildArtifactRecord,
  FileProcessingCoverageSummary,
  FileProcessingFailureRecord,
  ProcessRunManifest,
  SourceProcessingRecord
} from "@beep/file-processing/Extraction/ExtractionManifest"
import type { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import { deriveArchiveChildArtifact } from "@beep/file-processing/Operation/OperationConstructors"
import {
  ExportArchiveOperation,
  ExtractFileOperation,
  ProcessFileOperation
} from "@beep/file-processing/Operation/OperationSchema"
import { isPathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyPolicy"
import { makeFileProcessingServiceLayer } from "@beep/file-processing/Service/FileProcessingLayer"
import type { FileProcessingService } from "@beep/file-processing/Service/FileProcessingService"
import { extractFile, processFile } from "@beep/file-processing/Service/FileProcessingService"
import {
  classifyFormatFromExtension,
  classifyFormatFromMediaType,
  classifySourceFormat,
  FileFormatFamily,
  StrategyPreference
} from "@beep/file-processing/Strategy/Strategy"
import { TestFileProcessingEngine } from "@beep/file-processing/test"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"

import { fcRuns } from "./support/fcRuns.ts"

const fixtureHex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"

const pathSegmentArbitrary = Arbitrary.schema(S.String.check(S.isPattern(/^[a-z][a-z0-9-]{0,12}$/)))

const testPreference = StrategyPreference.make({ engine: "Test" })

const assertJsonRoundTrip = Effect.fnUntraced(function* <A>(codec: {
  readonly value: A
  readonly encode: (value: A) => Effect.Effect<string, S.SchemaError>
  readonly decode: (json: string) => Effect.Effect<A, S.SchemaError>
}): Effect.fn.Return<void, S.SchemaError> {
  const encoded = yield* codec.encode(codec.value)
  const decoded = yield* codec.decode(encoded)
  const reencoded = yield* codec.encode(decoded)
  expect(reencoded).toBe(encoded)
})

const fixtureIds = Effect.all(
  {
    artifactId: ArtifactId.decodeEffect(`artifact:${fixtureHex}`),
    digest: ContentDigest.decodeEffect(`sha256:${fixtureHex}`),
    operationId: OperationId.decodeEffect(`operation:${fixtureHex}`)
  },
  { concurrency: 1 }
)

interface SourceOptions {
  readonly extension: string
  readonly text?: string
}

const makeSource = Effect.fnUntraced(function* (
  options: SourceOptions
): Effect.fn.Return<SourceArtifact, S.SchemaError> {
  const content = O.match(O.fromUndefinedOr(options.text), {
    onNone: () => ({ sizeBytes: 11 }),
    onSome: (text) => ({ sizeBytes: text.length, text })
  })
  return yield* SourceArtifact.decodeUnknownEffect({
    digest: `sha256:${fixtureHex}`,
    extension: options.extension,
    id: `artifact:${fixtureHex}`,
    locator: { kind: "Synthetic", value: `fixtures/readme.${options.extension}` },
    name: `readme.${options.extension}`,
    relativePath: `readme.${options.extension}`,
    ...content
  })
})

const serviceLayer = makeFileProcessingServiceLayer([TestFileProcessingEngine]).pipe(
  Layer.provide(Digest.layerWebCrypto)
)

describe("@beep/file-processing", () => {
  layer(Digest.layerWebCrypto)("derives child artifact ids distinct from their source artifact", (it) => {
    it.effect(
      "derives child artifact ids distinct from their source artifact",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
        const ids = yield* fixtureIds
        const childId = yield* deriveArtifactId([ids.artifactId, "children/synthetic-message.txt"])

        expect(childId).not.toBe(ids.artifactId)
        assertTrue(Str.startsWith("artifact:")(childId))
      })
    )

    it.effect(
      "rejects a backslash archive child path as an export failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
        const ids = yield* fixtureIds
        const source = yield* makeSource({ extension: "pst" })
        const operation = ExportArchiveOperation.make({
          format: "Pst",
          operationId: ids.operationId,
          operationKind: "ExportArchive",
          preference: testPreference,
          source
        })
        const message = yield* deriveArchiveChildArtifact(operation, "children\\windows-message.txt", {
          subject: "Synthetic",
          engine: "test"
        }).pipe(
          Effect.match({
            onFailure: (failure) => failure.message,
            onSuccess: (child) => `derived ${child.relativePath}`
          })
        )

        assertInclude(message, "Synthetic child artifact path was not POSIX-normalized.")
      })
    )
  })

  it.effect.prop(
    "round-trips schema-derived artifact and operation payloads",
    {
      artifactId: Arbitrary.schema(ArtifactId),
      digest: Arbitrary.schema(ContentDigest),
      operationId: Arbitrary.schema(OperationId),
      source: Arbitrary.schema(SourceArtifact),
      extractOperation: Arbitrary.schema(ExtractFileOperation),
      processOperation: Arbitrary.schema(ProcessFileOperation)
    },
    Effect.fnUntraced(function* ({
      artifactId,
      digest,
      operationId,
      source,
      extractOperation,
      processOperation
    }): Effect.fn.Return<void, S.SchemaError> {
      const decodedArtifactId = yield* ArtifactId.decodeEffect(artifactId)
      const decodedDigest = yield* ContentDigest.decodeEffect(digest)
      const decodedOperationId = yield* OperationId.decodeEffect(operationId)
      const encodedSource = yield* SourceArtifact.encodeEffect(source)
      const decodedSource = yield* SourceArtifact.decodeEffect(encodedSource)
      const reencodedSource = yield* SourceArtifact.encodeEffect(decodedSource)
      const encodedExtract = yield* ExtractFileOperation.encodeEffect(extractOperation)
      const decodedExtract = yield* ExtractFileOperation.decodeEffect(encodedExtract)
      const reencodedExtract = yield* ExtractFileOperation.encodeEffect(decodedExtract)
      const encodedProcess = yield* ProcessFileOperation.encodeEffect(processOperation)
      const decodedProcess = yield* ProcessFileOperation.decodeEffect(encodedProcess)
      const reencodedProcess = yield* ProcessFileOperation.encodeEffect(decodedProcess)

      strictEqual(decodedArtifactId, artifactId)
      strictEqual(decodedDigest, digest)
      strictEqual(decodedOperationId, operationId)
      deepStrictEqual(reencodedSource, encodedSource)
      strictEqual(decodedExtract.operationKind, "Extract")
      deepStrictEqual(reencodedExtract, encodedExtract)
      strictEqual(decodedProcess.operationKind, "Process")
      deepStrictEqual(reencodedProcess, encodedProcess)
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect.prop(
    "round-trips TextSpan through its encoded shape and generated invariant",
    { span: Arbitrary.schema(TextSpan) },
    Effect.fnUntraced(function* ({ span }): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* TextSpan.encodeEffect(span)
      const decoded = yield* TextSpan.decodeUnknownEffect(encoded)
      const reencoded = yield* TextSpan.encodeEffect(decoded)

      deepStrictEqual(reencoded, encoded)
      assertTrue(Number.isInteger(span.startOffset))
      assertTrue(Number.isInteger(span.endOffset))
      expect(span.startOffset).toBeGreaterThanOrEqual(0)
      expect(span.endOffset).toBeGreaterThanOrEqual(span.startOffset)
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect(
    "rejects invalid TextSpan offsets at decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const negative = yield* Effect.exit(TextSpan.decodeUnknownEffect({ endOffset: 1, startOffset: -1, text: "bad" }))
      const inverted = yield* Effect.exit(TextSpan.decodeUnknownEffect({ endOffset: 1, startOffset: 2, text: "bad" }))

      assertTrue(Exit.isFailure(negative))
      assertTrue(Exit.isFailure(inverted))
    })
  )

  it.effect.prop(
    "round-trips file-processing JSON codecs byte-identically",
    {
      manifest: Arbitrary.schema(ProcessRunManifest),
      summary: Arbitrary.schema(FileProcessingCoverageSummary),
      sourceRecord: Arbitrary.schema(SourceProcessingRecord),
      failureRecord: Arbitrary.schema(FileProcessingFailureRecord),
      childRecord: Arbitrary.schema(ChildArtifactRecord)
    },
    Effect.fnUntraced(function* ({
      manifest,
      summary,
      sourceRecord,
      failureRecord,
      childRecord
    }): Effect.fn.Return<void, S.SchemaError> {
      yield* assertJsonRoundTrip({
        value: manifest,
        encode: encodeProcessRunManifestJson,
        decode: ProcessRunManifest.FromJson.decodeUnknownEffect
      })
      yield* assertJsonRoundTrip({
        value: summary,
        encode: encodeFileProcessingCoverageSummaryJson,
        decode: FileProcessingCoverageSummary.FromJson.decodeUnknownEffect
      })
      yield* assertJsonRoundTrip({
        value: sourceRecord,
        encode: encodeSourceProcessingRecordJson,
        decode: SourceProcessingRecord.FromJson.decodeUnknownEffect
      })
      yield* assertJsonRoundTrip({
        value: failureRecord,
        encode: encodeFileProcessingFailureRecordJson,
        decode: FileProcessingFailureRecord.FromJson.decodeUnknownEffect
      })
      yield* assertJsonRoundTrip({
        value: childRecord,
        encode: encodeChildArtifactRecordJson,
        decode: ChildArtifactRecord.FromJson.decodeUnknownEffect
      })
    }),
    { arbitrary: fcRuns(50) }
  )

  it.prop(
    "keeps path containment explicit and property-tested",
    { rootName: pathSegmentArbitrary, leafName: pathSegmentArbitrary },
    ({ rootName, leafName }) => {
      const root = `/srv/${rootName}`
      const child = `${root}/${leafName}`

      assertTrue(isPathWithinRoot(root, root))
      assertTrue(!isPathWithinRoot(`${root}/`, `${root}\\${leafName}`))
      assertTrue(isPathWithinRoot(root, child))
      assertTrue(!isPathWithinRoot(root, `/srv/${rootName}-evil/${leafName}`))
      assertTrue(!isPathWithinRoot(root, `${root}/../${rootName}/${leafName}`))
      assertTrue(isPathWithinRoot(`C:\\srv\\${rootName}`, `C:\\srv\\${rootName}\\${leafName}`))
      assertTrue(isPathWithinRoot(`C:/srv/${rootName}`, `C:\\srv\\${rootName}\\${leafName}`))
    },
    { arbitrary: fcRuns(50) }
  )

  it("classifies every recognized extension into its format family", () => {
    const cases: ReadonlyArray<readonly [string | undefined, FileFormatFamily]> = [
      ["doc", "Doc"],
      ["docx", "Docx"],
      ["docm", "Docm"],
      ["rtf", "Rtf"],
      ["htm", "Html"],
      ["html", "Html"],
      ["xhtml", "Xhtml"],
      ["pdf", "PdfTextLayer"],
      ["pst", "Pst"],
      ["eml", "Eml"],
      ["msg", "Msg"],
      ["txt", "PlainText"],
      ["markdown", "Markdown"],
      ["png", "ImageMetadata"],
      ["xls", "Xls"],
      ["xlsx", "Xlsx"],
      ["zip", "Unknown"],
      [undefined, "Unknown"]
    ]

    deepStrictEqual(
      A.map(cases, ([extension]) => classifyFormatFromExtension(extension)),
      A.map(cases, ([, family]) => family)
    )
    strictEqual(FileFormatFamily.processCapability("ImageMetadata"), "ExtractMetadata")
    strictEqual(FileFormatFamily.processCapability("PdfTextLayer"), "ExtractText")
  })

  it("classifies saved mail by media type when the extension says nothing", () => {
    strictEqual(classifyFormatFromMediaType("message/rfc822"), "Eml")
    strictEqual(classifyFormatFromMediaType("application/vnd.ms-outlook"), "Msg")
    strictEqual(classifyFormatFromMediaType("application/zip"), "Unknown")
    strictEqual(classifyFormatFromMediaType(undefined), "Unknown")

    strictEqual(classifySourceFormat("eml", undefined), "Eml")
    strictEqual(classifySourceFormat("bin", "message/rfc822"), "Eml")
    strictEqual(classifySourceFormat(undefined, "application/vnd.ms-outlook"), "Msg")
    strictEqual(
      classifySourceFormat("txt", "message/rfc822"),
      "PlainText",
      "a recognized extension wins over the media type"
    )
    strictEqual(classifySourceFormat(undefined, undefined), "Unknown")
    strictEqual(FileFormatFamily.processCapability("Eml"), "ExtractText")
  })

  layer(serviceLayer)("extracts synthetic text through the service contract", (it) => {
    it.effect(
      "extracts synthetic text through the service contract",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError | FileProcessingOperationError,
        FileProcessingService
      > {
        const ids = yield* fixtureIds
        const source = yield* makeSource({ extension: "md", text: "hello proof" })
        const result = yield* extractFile(
          ExtractFileOperation.make({
            format: "Markdown",
            operationId: ids.operationId,
            operationKind: "Extract",
            preference: testPreference,
            source
          })
        )

        strictEqual(result.text, "hello proof")
        strictEqual(result.format, "Markdown")
      })
    )
  })

  layer(serviceLayer)("processes synthetic text through the service contract", (it) => {
    it.effect(
      "processes synthetic text through the service contract",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError | FileProcessingOperationError,
        FileProcessingService
      > {
        const ids = yield* fixtureIds
        const source = yield* makeSource({ extension: "md", text: "hello proof" })
        const result = yield* processFile(
          ProcessFileOperation.make({
            exportChildren: false,
            operationId: ids.operationId,
            operationKind: "Process",
            preference: testPreference,
            source
          })
        )

        assertTrue(ProcessFileResult.guards.Extracted(result))
        strictEqual(result.extraction.text, "hello proof")
      })
    )
  })

  layer(serviceLayer)("exports PST children through process when requested", (it) => {
    it.effect(
      "exports PST children through process when requested",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError | FileProcessingOperationError,
        FileProcessingService
      > {
        const ids = yield* fixtureIds
        const source = yield* makeSource({ extension: "pst" })
        const result = yield* processFile(
          ProcessFileOperation.make({
            exportChildren: true,
            operationId: ids.operationId,
            operationKind: "Process",
            preference: testPreference,
            source
          })
        )

        assertTrue(ProcessFileResult.guards.ArchiveExported(result))
        strictEqual(result.archiveExport.children.length, 1)
        assertTrue(A.every(result.archiveExport.children, (child) => child.id !== ids.artifactId))
      })
    )
  })

  layer(serviceLayer)("skips PST child export when it is not requested", (it) => {
    it.effect(
      "skips PST child export when it is not requested",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError | FileProcessingOperationError,
        FileProcessingService
      > {
        const ids = yield* fixtureIds
        const source = yield* makeSource({ extension: "pst" })
        const result = yield* processFile(
          ProcessFileOperation.make({
            exportChildren: false,
            operationId: ids.operationId,
            operationKind: "Process",
            preference: testPreference,
            source
          })
        )

        assertTrue(ProcessFileResult.guards.Skipped(result))
        strictEqual(result.skipReason, "OperationNotRequired")
      })
    )
  })

  it.effect(
    "defines ContentDigest over the shared sha256: grammar with its encoded form unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const digest = yield* ContentDigest.decodeEffect(`sha256:${fixtureHex}`)
      const general: Sha256PrefixedDigest = digest
      const encoded = yield* ContentDigest.encodeEffect(digest)

      strictEqual(encoded, `sha256:${fixtureHex}`)
      assertTrue(S.is(Sha256PrefixedDigest)(general))
      deepStrictEqual(A.filter([fixtureHex, `sha256:${fixtureHex}0`, `SHA256:${fixtureHex}`], ContentDigest.is), [])
    })
  )
})
