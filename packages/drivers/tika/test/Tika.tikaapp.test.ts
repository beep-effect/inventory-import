/**
 * The tika-app engine runs a bash stand-in for the `java` executable, written into a temporary directory by each
 * case: it extracts trimmed text and flattened metadata from the caller's snapshot, returns metadata only for an
 * image, and maps a missing source, a non-zero exit and a missing executable to operation errors.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as References from "effect/References"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ArtifactLocator, SourceArtifact } from "@beep/file-processing/Artifact/Artifact"
import { ExportArchiveOperation, ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import { PosInt } from "@beep/file-processing/PosInt/PosInt"
import type { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
import { decodeTestOperationIdentifiers } from "@beep/file-processing/test"
import { PosixPath } from "@beep/schema/PosixPath"
import { TikaContentText } from "@beep/tika/TikaResponse"
import { TikaAppEngineConfig, makeTikaAppFileProcessingEngine } from "@beep/tika/TikaTikaapp"

import { fcRuns } from "./support/fcRuns.ts"

type TestRequirements =
  | ChildProcessSpawner.ChildProcessSpawner
  | Digest.Digest
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope

/** The platform, and the digest an archive export names its children with. */
const AppLayer = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)

const jarPath = "/opt/tika/tika-app.jar"

const stubJava = `#!/usr/bin/env bash
printf '%s' '[{"Content-Type":"application/pdf","dc:title":"Probe Title","X-TIKA:Parsed-By":["org.apache.tika.parser.CompositeParser","org.apache.tika.parser.pdf.PDFParser"],"X-TIKA:content":"\\n\\n  hello corpus world\\n\\n"}]'
exit 0
`

const failingStub = `#!/usr/bin/env bash
exit 1
`

const echoSourceStub = `#!/usr/bin/env bash
source="\${@: -1}"
printf '[{"Content-Type":"application/pdf","X-TIKA:content":"%s"}]' "$(cat "$source")"
exit 0
`

const encodeTikaContentText = S.encodeEffect(TikaContentText)
const decodeTikaContentText = S.decodeEffect(TikaContentText)

/**
 * A temporary directory holding an executable stand-in for `java` and a source file, and an extraction operation
 * whose source carries that file's bytes.
 */
const fixture = Effect.fnUntraced(function* (setup: {
  readonly format: FileFormatFamily
  readonly script: string
}): Effect.fn.Return<
  { readonly operation: ExtractFileOperation; readonly sourcePath: string; readonly stubPath: string },
  PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const dir = yield* fs.makeTempDirectoryScoped({ prefix: "tika-app-test-" })
  const stubPath = path.join(dir, "java-stub")
  yield* fs.writeFileString(stubPath, setup.script)
  yield* fs.chmod(stubPath, 0o755)
  const sourcePath = path.join(dir, "document.pdf")
  const sourceBytes = new TextEncoder().encode("not a real pdf")
  yield* fs.writeFile(sourcePath, sourceBytes)

  const { artifactId, digest, operationId } = yield* decodeTestOperationIdentifiers()
  const locatorValue = yield* S.decodeEffect(PosixPath)(sourcePath)
  const relativePath = yield* S.decodeEffect(PosixPath)("document.pdf")

  const operation = ExtractFileOperation.make({
    format: setup.format,
    operationId,
    operationKind: "Extract",
    preference: { engine: "Tika" },
    source: SourceArtifact.make({
      bytes: sourceBytes,
      digest,
      extension: "pdf",
      id: artifactId,
      locator: ArtifactLocator.make({ kind: "File", value: locatorValue }),
      name: "document.pdf",
      relativePath,
      sizeBytes: S.Natural.make(sourceBytes.length)
    })
  })

  return { operation, sourcePath, stubPath }
})

const stubEngine = (javaPath: string) =>
  makeTikaAppFileProcessingEngine(TikaAppEngineConfig.make({ jarPath, javaPath }))

let logged: ReadonlyArray<Readonly<Record<string, unknown>>> = []
const capturingLogger = Logger.make((options) => {
  logged = A.append(logged, Logger.formatStructured.log(options).annotations)
})

describe("TikaAppEngineConfig", () => {
  it.effect(
    "keeps tika-app schema wire inputs and normalization stable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const config = yield* TikaAppEngineConfig.decodeEffect({ jarPath })

      strictEqual(config.javaPath, "java")
      strictEqual(config.timeoutMillis, PosInt.make(120_000))
      const encoded = yield* TikaAppEngineConfig.encodeEffect(config)
      deepStrictEqual(encoded, { jarPath, javaPath: "java", timeoutMillis: 120_000 })
      assertSome(TikaContentText.decodeUnknownOption("\n  hello corpus world\n\n"), "hello corpus world")
    })
  )

  it.effect.prop(
    "round-trips schema-derived tika-app schemas through encoded form",
    [Arbitrary.schema(TikaAppEngineConfig), Arbitrary.schema(TikaContentText)],
    Effect.fnUntraced(function* ([config, contentText]): Effect.fn.Return<void, S.SchemaError> {
      const encodedConfig = yield* TikaAppEngineConfig.encodeEffect(config)
      const decodedConfig = yield* TikaAppEngineConfig.decodeEffect(encodedConfig)
      const reencodedConfig = yield* TikaAppEngineConfig.encodeEffect(decodedConfig)
      deepStrictEqual(reencodedConfig, encodedConfig)
      assertTrue(TikaAppEngineConfig.equivalence(decodedConfig, config))

      const encodedText = yield* encodeTikaContentText(contentText)
      const decodedText = yield* decodeTikaContentText(encodedText)
      strictEqual(decodedText, contentText)
    }),
    { arbitrary: fcRuns(25) }
  )
})

describe("makeTikaAppFileProcessingEngine", () => {
  it.layer(AppLayer, { excludeTestServices: true })("with a bash stand-in for java", (it) => {
    it.effect(
      "refuses extraction when the caller omits source bytes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { operation, stubPath } = yield* fixture({ format: "PdfTextLayer", script: stubJava })
        const engine = yield* stubEngine(stubPath)
        const withoutBytes = ExtractFileOperation.make(
          Struct.assign(operation, { source: SourceArtifact.make(Struct.omit(operation.source, ["bytes"])) })
        )

        const error = yield* engine.extract(withoutBytes).pipe(Effect.flip)

        strictEqual(error.reason, "FileExtractionFailed")
        assertTrue(Str.includes("caller-supplied source bytes")(error.message))
      })
    )

    it.effect(
      "reports archive export as unsupported",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { operation, stubPath } = yield* fixture({ format: "PdfTextLayer", script: stubJava })
        const engine = yield* stubEngine(stubPath)
        const exportOperation = ExportArchiveOperation.make({
          format: "Pst",
          operationId: operation.operationId,
          operationKind: "ExportArchive",
          preference: { engine: "Tika" },
          source: operation.source
        })

        const error = yield* engine.exportArchive(exportOperation).pipe(Effect.flip)

        strictEqual(error.reason, "UnsupportedFileFormat")
      })
    )

    it.effect(
      "extracts trimmed text and stringified metadata via tika-app",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { operation, stubPath } = yield* fixture({ format: "PdfTextLayer", script: stubJava })
        const engine = yield* stubEngine(stubPath)

        const result = yield* engine.extract(operation)

        strictEqual(result.engine, "apache-tika")
        strictEqual(result.text, "hello corpus world")
        strictEqual(result.metadata["Content-Type"], "application/pdf")
        strictEqual(result.metadata["dc:title"], "Probe Title")
        assertTrue(O.fromUndefinedOr(result.metadata["X-TIKA:Parsed-By"]).pipe(O.exists(Str.includes("PDFParser"))))
        assertNone(O.fromUndefinedOr(result.metadata["X-TIKA:content"]))
      })
    )

    it.effect(
      "returns metadata only for image-metadata sources",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { operation, stubPath } = yield* fixture({ format: "ImageMetadata", script: stubJava })
        const engine = yield* stubEngine(stubPath)

        const result = yield* engine.extract(operation)

        assertNone(O.fromUndefinedOr(result.text))
        strictEqual(result.metadata["Content-Type"], "application/pdf")
      })
    )

    it.effect(
      "extracts the caller-supplied snapshot instead of reopening the locator",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const fs = yield* FileSystem.FileSystem
        const { operation, sourcePath, stubPath } = yield* fixture({ format: "PdfTextLayer", script: echoSourceStub })
        yield* fs.writeFileString(sourcePath, "swapped after hash")
        const engine = yield* stubEngine(stubPath)

        const result = yield* engine.extract(operation)

        strictEqual(result.text, "not a real pdf")
      })
    )

    it.effect(
      "maps a non-zero tika exit to FileExtractionFailed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { operation, stubPath } = yield* fixture({ format: "PdfTextLayer", script: failingStub })
        const engine = yield* stubEngine(stubPath)

        const error = yield* engine.extract(operation).pipe(Effect.flip)

        strictEqual(error.reason, "FileExtractionFailed")
      })
    )
  })

  it.layer(
    Layer.mergeAll(
      NodeServices.layer,
      Logger.layer([capturingLogger]),
      Layer.succeed(References.MinimumLogLevel, "Debug")
    ),
    { excludeTestServices: true }
  )("with no java executable", (it) => {
    it.effect(
      "maps a missing java executable to EngineUnavailable and logs no path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestRequirements> {
        const { operation } = yield* fixture({ format: "PdfTextLayer", script: stubJava })
        const executable = "/nonexistent/java-missing"
        const engine = yield* stubEngine(executable)
        logged = []

        const error = yield* engine.extract(operation).pipe(Effect.flip)

        strictEqual(error.reason, "EngineUnavailable")
        assertFalse(Str.includes(executable)(error.message))
        deepStrictEqual(logged, [{ "error.kind": "NotFound", "error.type": "PlatformError" }])
      })
    )
  })
})
