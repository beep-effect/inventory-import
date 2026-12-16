/**
 * A real Tika Server reports its version, extracts text and metadata from generated documents of every server format,
 * returns metadata only for an image, and keeps a junk payload inside the operation error contract. Every case skips
 * unless `BEEP_TEST_TIKA_URL` names a running server.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it } from "@effect/vitest"
import { assertDefined, assertInclude, assertNone, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import type { TestContext } from "vitest"

import { ArtifactLocator, SourceArtifact } from "@beep/file-processing/Artifact/Artifact"
import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import type { FileProcessingEngineShape } from "@beep/file-processing/Service/FileProcessingService"
import type { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
import { decodeTestOperationIdentifiers } from "@beep/file-processing/test"
import { PosixPath } from "@beep/schema/PosixPath"
import { TikaServerEngineConfig } from "@beep/tika/TikaConfig"
import { makeTikaServerFileProcessingEngine } from "@beep/tika/TikaServer"

import {
  liveHtml,
  liveMarkdown,
  liveMarker,
  livePlainText,
  liveRtf,
  liveXhtml,
  makeLiveDoc,
  makeLiveDocx,
  makeLivePdf,
  makeLivePng
} from "./live-fixtures.ts"

const BEEP_TEST_TIKA_URL_ENV = "BEEP_TEST_TIKA_URL"
const SKIP_MESSAGE = `Live Tika Server requires ${BEEP_TEST_TIKA_URL_ENV}.`

const LiveLayer = Layer.merge(FetchHttpClient.layer, NodeServices.layer)

type LiveRequirements = FileSystem.FileSystem | HttpClient.HttpClient | Path.Path | Scope.Scope

type LiveError = Config.ConfigError | FileProcessingOperationError | PlatformError.PlatformError | S.SchemaError

interface LiveFixture {
  readonly bytes: Uint8Array
  readonly extension: string
  readonly format: FileFormatFamily
}

const liveTikaUrl = Config.String(BEEP_TEST_TIKA_URL_ENV).pipe(Config.option, Effect.map(O.filter(Str.isNonEmpty)))

/** Runs a live case against the configured server, and skips it when none is configured. */
const whenConfigured = Effect.fnUntraced(function* (live: {
  readonly body: (engine: FileProcessingEngineShape) => Effect.Effect<void, LiveError, LiveRequirements>
  readonly context: TestContext
}): Effect.fn.Return<void, LiveError, LiveRequirements> {
  const baseUrl = yield* liveTikaUrl
  return yield* O.match(baseUrl, {
    onNone: () => Effect.sync(() => live.context.skip(SKIP_MESSAGE)),
    onSome: Effect.fnUntraced(function* (url: string): Effect.fn.Return<void, LiveError, LiveRequirements> {
      const config = yield* TikaServerEngineConfig.decodeEffect({ baseUrl: url, timeoutMillis: 30_000 })
      const engine = yield* makeTikaServerFileProcessingEngine(config)
      return yield* live.body(engine)
    })
  })
})

const liveOperation = Effect.fnUntraced(function* (
  fixture: LiveFixture
): Effect.fn.Return<
  ExtractFileOperation,
  PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const dir = yield* fs.makeTempDirectoryScoped({ prefix: "tika-server-live-" })
  const name = `fixture.${fixture.extension}`
  const filePath = path.join(dir, name)
  yield* fs.writeFile(filePath, fixture.bytes)

  const { artifactId, digest, operationId } = yield* decodeTestOperationIdentifiers()
  const locatorValue = yield* S.decodeEffect(PosixPath)(filePath)
  const relativePath = yield* S.decodeEffect(PosixPath)(name)

  return ExtractFileOperation.make({
    format: fixture.format,
    operationId,
    operationKind: "Extract",
    preference: { engine: "Tika" },
    source: SourceArtifact.make({
      bytes: fixture.bytes,
      digest,
      extension: fixture.extension,
      id: artifactId,
      locator: ArtifactLocator.make({ kind: "File", value: locatorValue }),
      name,
      relativePath,
      sizeBytes: S.Natural.make(fixture.bytes.length)
    })
  })
})

const textFixtures: ReadonlyArray<LiveFixture> = [
  { bytes: livePlainText, extension: "txt", format: "PlainText" },
  { bytes: liveMarkdown, extension: "md", format: "Markdown" },
  { bytes: liveHtml, extension: "html", format: "Html" },
  { bytes: liveXhtml, extension: "xhtml", format: "Xhtml" },
  { bytes: liveRtf, extension: "rtf", format: "Rtf" },
  { bytes: makeLiveDoc(), extension: "doc", format: "Doc" },
  { bytes: makeLiveDocx(), extension: "docx", format: "Docx" }
]

describe("@beep/tika live Tika Server", () => {
  it.layer(LiveLayer, { excludeTestServices: true, timeout: "60 seconds" })("with a real Tika Server", (it) => {
    it.effect(
      "reports a runtime Apache Tika version from the live server",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveError, LiveRequirements> {
        yield* whenConfigured({
          body: (engine) =>
            Effect.sync(() => {
              assertTrue(O.fromUndefinedOr(engine.descriptor.version).pipe(O.exists(Str.includes("Tika"))))
            }),
          context
        })
      })
    )

    for (const fixture of textFixtures) {
      it.effect(
        `extracts live text and metadata for ${fixture.format}`,
        Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveError, LiveRequirements> {
          yield* whenConfigured({
            body: Effect.fnUntraced(function* (engine): Effect.fn.Return<void, LiveError, LiveRequirements> {
              const operation = yield* liveOperation(fixture)
              const result = yield* engine.extract(operation)

              strictEqual(result.engine, "apache-tika")
              // Word extraction fails silently (HTTP 200, empty text), so the marker is what proves extraction.
              assertInclude(result.text, liveMarker)
              assertDefined(result.metadata["Content-Type"])
            }),
            context
          })
        })
      )
    }

    it.effect(
      "extracts live text-layer content from a generated PDF",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveError, LiveRequirements> {
        yield* whenConfigured({
          body: Effect.fnUntraced(function* (engine): Effect.fn.Return<void, LiveError, LiveRequirements> {
            const operation = yield* liveOperation({ bytes: makeLivePdf(), extension: "pdf", format: "PdfTextLayer" })
            const result = yield* engine.extract(operation)

            assertInclude(result.metadata["Content-Type"], "pdf")
            assertInclude(result.text, liveMarker)
          }),
          context
        })
      })
    )

    it.effect(
      "returns live metadata only for a generated PNG",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveError, LiveRequirements> {
        yield* whenConfigured({
          body: Effect.fnUntraced(function* (engine): Effect.fn.Return<void, LiveError, LiveRequirements> {
            const operation = yield* liveOperation({ bytes: makeLivePng(), extension: "png", format: "ImageMetadata" })
            const result = yield* engine.extract(operation)

            assertNone(O.fromUndefinedOr(result.text))
            assertInclude(result.metadata["Content-Type"], "png")
          }),
          context
        })
      })
    )

    it.effect(
      "keeps an unparseable live payload inside the operation error contract",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveError, LiveRequirements> {
        yield* whenConfigured({
          body: Effect.fnUntraced(function* (engine): Effect.fn.Return<void, LiveError, LiveRequirements> {
            const operation = yield* liveOperation({
              bytes: new Uint8Array([0x00, 0x01, 0x02, 0x03, 0x04]),
              extension: "doc",
              format: "Doc"
            })
            const outcome = yield* Effect.result(engine.extract(operation))

            // Tika may answer 415 or 422, or read the junk as an empty document; no HTTP error may escape as itself.
            assertTrue(Result.isSuccess(outcome) || FileProcessingOperationError.is(outcome.failure))
          }),
          context
        })
      })
    )
  })
})
