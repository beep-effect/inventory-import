/**
 * A real pffexport exports a real PST named by `BEEP_TEST_LIBPFF_PST`; both live cases skip when it is unset.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { identity, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { TestContext } from "vitest"

import { ArtifactLocator, SourceArtifact } from "@beep/file-processing/Artifact/Artifact"
import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"
import { StrategyPreference } from "@beep/file-processing/Strategy/Strategy"
import { decodeTestOperationIdentifiers } from "@beep/file-processing/test"
import { PFFEXPORT_MESSAGES_SUFFIX, PffexportMessageRecord } from "@beep/libpff/LibpffMessages"
import { makePffexportFileProcessingEngine, PffexportEngineConfig } from "@beep/libpff/LibpffPffexport"
import { PosixPath } from "@beep/schema/PosixPath"

import { fcRuns } from "../support/fcRuns.ts"

const TestServices = Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)

type TestRequirements =
  | ChildProcessSpawner.ChildProcessSpawner
  | Digest.Digest
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope

const BEEP_TEST_LIBPFF_PST_ENV = "BEEP_TEST_LIBPFF_PST"
const notConfiguredMessage = "BEEP_TEST_LIBPFF_PST is not configured; real PST integration did not run"

const decodePosixPath = S.decodeEffect(PosixPath)
const decodeMessageRecord = S.decodeUnknownEffect(S.fromJsonString(PffexportMessageRecord))

const nonBlankLivePstPath = Effect.fnUntraced(function* (): Effect.fn.Return<O.Option<string>, Config.ConfigError> {
  const configured = yield* Config.option(Config.String(BEEP_TEST_LIBPFF_PST_ENV))
  return O.filter(configured, Str.isNonEmpty)
})

const liveOperation = Effect.fnUntraced(function* (
  pstPath: string
): Effect.fn.Return<
  { readonly exportRoot: string; readonly operation: ExportArchiveOperation },
  PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const sourceBytes = yield* fs.readFile(pstPath)
  const exportRoot = yield* fs.makeTempDirectoryScoped({ prefix: "libpff-pffexport-live-" })

  const { artifactId, digest, operationId } = yield* decodeTestOperationIdentifiers()
  const locatorValue = yield* decodePosixPath(pstPath)
  const relativePath = yield* decodePosixPath(path.basename(pstPath))

  const operation = ExportArchiveOperation.make({
    format: "Pst",
    operationId,
    operationKind: "ExportArchive",
    preference: StrategyPreference.make({ engine: "Libpff" }),
    source: SourceArtifact.make({
      bytes: sourceBytes,
      digest,
      extension: "pst",
      id: artifactId,
      locator: ArtifactLocator.make({ kind: "File", value: locatorValue }),
      name: path.basename(pstPath),
      relativePath,
      sizeBytes: S.Natural.make(sourceBytes.length)
    })
  })

  return { exportRoot, operation }
})

const encoder = new TextEncoder()

const hasFoldPoint = (line: string): boolean => pipe(line, Str.includes(" "))

const checkEmlChild = Effect.fnUntraced(function* (located: {
  readonly exportRoot: string
  readonly relativePath: string
}): Effect.fn.Return<boolean, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const eml = yield* fs.readFileString(path.join(located.exportRoot, located.relativePath))
  const headerBlock = pipe(
    eml,
    Str.indexOf("\r\n\r\n"),
    O.match({
      onNone: () => pipe(eml, Str.slice(0, -1)),
      onSome: (separator) => pipe(eml, Str.slice(0, separator))
    })
  )
  const overLong = A.filter(Str.split(eml, /\r?\n/), (line) => hasFoldPoint(line) && encoder.encode(line).length > 998)
  deepStrictEqual(
    overLong,
    [],
    "headers fold and a longer body line goes to base64; only a line with no space may stay over 998 octets"
  )
  expect(headerBlock).not.toContain("X-Beep-Libpff-Client-Submit-Time")
  return pipe(headerBlock, Str.match(/(?:^|\r\n)Date: /), O.isSome)
})

const exportsRealPst = Effect.fnUntraced(function* (
  pstPath: string
): Effect.fn.Return<void, unknown, TestRequirements> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { exportRoot, operation } = yield* liveOperation(pstPath)
  const engine = yield* makePffexportFileProcessingEngine(
    PffexportEngineConfig.make({ existingExportPolicy: "Replace", exportRoot })
  )

  assertFalse(P.isUndefined(engine.descriptor.version))

  const result = yield* engine.exportArchive(operation)

  strictEqual(result.engine, "libpff")
  assertTrue(A.isReadonlyArrayNonEmpty(result.children))
  assertTrue(A.every(result.children, (child) => pipe(child.id, Str.startsWith("artifact:"))))

  const jsonlName = `${operation.source.id}${PFFEXPORT_MESSAGES_SUFFIX}`
  const hasItems = A.some(result.children, (child) => child.relativePath === jsonlName)
  if (hasItems) {
    const emlChildren = A.filter(result.children, (child) => pipe(child.relativePath, Str.endsWith("/Message.eml")))
    assertTrue(A.isReadonlyArrayNonEmpty(emlChildren))
    const jsonl = yield* fs.readFileString(path.join(exportRoot, jsonlName))
    const firstLine = yield* Effect.fromOption(A.head(A.filter(Str.split(jsonl, "\n"), Str.isNonEmpty)))
    const record = yield* decodeMessageRecord(firstLine)
    assertTrue(Str.isNonEmpty(record.messagePath))

    const dated = yield* Effect.forEach(
      emlChildren,
      (child) => checkEmlChild({ exportRoot, relativePath: child.relativePath }),
      { concurrency: 1 }
    )
    assertTrue(A.some(dated, identity), "a parseable client-submit time yields a real Date header")
  }
})

const keepsMissingSourceInContract = Effect.fnUntraced(function* (
  pstPath: string
): Effect.fn.Return<void, unknown, TestRequirements> {
  const fs = yield* FileSystem.FileSystem
  const exportRoot = yield* fs.makeTempDirectoryScoped({ prefix: "libpff-pffexport-live-missing-" })
  const { operation } = yield* liveOperation(pstPath)
  const engine = yield* makePffexportFileProcessingEngine(PffexportEngineConfig.make({ exportRoot }))

  const missingLocatorValue = yield* decodePosixPath("/nonexistent/beep-live-missing.pst")
  const missingSource = SourceArtifact.make(
    Struct.assign(operation.source, {
      locator: ArtifactLocator.make({ kind: "File", value: missingLocatorValue })
    })
  )
  const error = yield* engine
    .exportArchive(ExportArchiveOperation.make(Struct.assign(operation, { source: missingSource })))
    .pipe(Effect.flip)

  assertTrue(error instanceof FileProcessingOperationError)
  strictEqual(error.reason, "ArchiveExportFailed")
})

describe("@beep/libpff live pffexport", () => {
  it.effect.prop(
    "round-trips schema-derived message records through the JSONL string codec",
    [Arbitrary.schema(PffexportMessageRecord)],
    Effect.fnUntraced(function* ([record]): Effect.fn.Return<void, S.SchemaError> {
      const json = yield* PffexportMessageRecord.encodeJson(record)
      const decoded = yield* decodeMessageRecord(json)
      const reencoded = yield* PffexportMessageRecord.encodeJson(decoded)
      strictEqual(reencoded, json)
    }),
    { arbitrary: fcRuns(25) }
  )

  it.layer(TestServices, { excludeTestServices: true })(
    "reports a runtime pffexport version and exports a real PST",
    (it) => {
      it.effect(
        "reports a runtime pffexport version and exports a real PST",
        Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, unknown, TestRequirements> {
          const pstPath = yield* nonBlankLivePstPath()
          yield* O.match(pstPath, {
            onNone: () => Effect.sync(() => context.skip(notConfiguredMessage)),
            onSome: exportsRealPst
          })
        })
      )
    }
  )

  it.layer(TestServices, { excludeTestServices: true })(
    "keeps a missing live source inside the operation error contract",
    (it) => {
      it.effect(
        "keeps a missing live source inside the operation error contract",
        Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, unknown, TestRequirements> {
          const pstPath = yield* nonBlankLivePstPath()
          yield* O.match(pstPath, {
            onNone: () => Effect.sync(() => context.skip(notConfiguredMessage)),
            onSome: keepsMissingSourceInContract
          })
        })
      )
    }
  )
})
