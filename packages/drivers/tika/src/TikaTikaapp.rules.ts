/**
 * The tika-app engine of the file-processing capability: extraction through the tika-app JAR, run as a Java
 * subprocess for each file.
 *
 * **Details**
 *
 * The engine writes the caller's bytes to a private temporary file, runs `java -jar tika-app.jar -J -t <file>`, and
 * reads the first metadata record of its output. It never reopens the source's locator: the bytes the caller hashed
 * are the bytes Tika reads.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ExtractionResult } from "@beep/file-processing/Extraction/Extraction"
import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import type { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import { PosInt } from "@beep/file-processing/PosInt/PosInt"
import type { FileProcessingEngineShape } from "@beep/file-processing/Service/FileProcessingService"
import { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
import { getSomesStruct } from "@beep/utils/Option"

import type { TikaError } from "./Tika.errors.ts"
import { TikaErrorOptions, makeTikaError } from "./Tika.errors.ts"
import { TikaFileProcessingEngine, TikaFileProcessingEngineDescriptor } from "./Tika.service.ts"
import { TikaOperationErrorWording, tikaOperationError } from "./TikaErrorTranslation.rules.ts"
import { decodeTikaResponseRecord, readTikaContentText, stringifyTikaMetadata } from "./TikaResponse.rules.ts"
import { $I } from "./internal/identity.ts"

const defaultJavaPath = "java"
const defaultTimeoutMillis = PosInt.make(120_000)
const forceKillAfter = Duration.millis(10_000)
const liveWording = TikaOperationErrorWording.make({})

/**
 * Configuration for the real tika-app subprocess engine: jar path, java binary, and per-file timeout.
 *
 * **Details**
 *
 * The Java executable defaults to `java`, found on the `PATH`, and the timeout to two minutes.
 *
 * **Example** (Name the JAR)
 *
 * ```ts
 * import { TikaAppEngineConfig } from "@beep/tika/TikaTikaapp"
 *
 * const config = TikaAppEngineConfig.make({ jarPath: "/opt/tika/tika-app.jar" })
 * config.javaPath // => "java"
 * config.timeoutMillis // => 120000
 * ```
 *
 * @see {@link TikaAppEngineConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TikaAppEngineConfig extends S.Opaque<TikaAppEngineConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    jarPath: S.NonEmptyString.annotateKey({
      description: "Path to the tika-app JAR file."
    }),
    javaPath: S.NonEmptyString.pipe(
      S.withConstructorDefault(Effect.succeed(defaultJavaPath)),
      S.annotateKey({
        description: "Java executable command or path used to run tika-app."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultJavaPath))
    ),
    timeoutMillis: PosInt.pipe(
      S.withConstructorDefault(Effect.succeed(defaultTimeoutMillis)),
      S.annotateKey({
        description: "Per-file tika-app extraction timeout in milliseconds."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultTimeoutMillis))
    )
  }).pipe(
    $I.annotate("TikaAppEngineConfig", {
      description: "Configuration for the real tika-app subprocess engine: jar path, java binary, and per-file timeout."
    })
  )
) {
  /**
   * Whether two tika-app configurations carry the same fields.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(TikaAppEngineConfig)

  /**
   * Decode an encoded tika-app configuration, applying its defaults.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(TikaAppEngineConfig)

  /**
   * Encode a tika-app configuration into its encoded wire shape.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(TikaAppEngineConfig)
}

export declare namespace TikaAppEngineConfig {
  /**
   * Encoded representation of {@link TikaAppEngineConfig}.
   *
   * @see {@link TikaAppEngineConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly jarPath: string
    readonly javaPath?: string
    readonly timeoutMillis?: number
  }
}

const spawnFailureKind = (error: PlatformError.PlatformError): string =>
  Match.value(error.reason).pipe(
    Match.tag("NotFound", () => "NotFound"),
    Match.orElse(() => "Unavailable")
  )

const snapshotFailure = (cause: string) => (): TikaError =>
  makeTikaError("EngineUnavailable", TikaErrorOptions.make({ cause }))

const snapshotFileName = (operation: ExtractFileOperation): string =>
  O.match(O.fromUndefinedOr(operation.source.extension), {
    onNone: () => "source",
    onSome: (extension) => `source.${extension}`
  })

/**
 * Make the tika-app engine for one JAR and Java executable.
 *
 * **Details**
 *
 * Detection is the scaffold engine's. Extraction needs the caller's bytes: it writes them, without following an
 * existing file and readable only by this user, to a scoped temporary directory, runs tika-app on that copy within
 * the configured timeout, and reads the first record of its JSON output; an image yields metadata only. A Java
 * executable that cannot be started gives `EngineUnavailable`, and a non-zero exit `FileExtractionFailed`. Archive
 * export is never offered.
 *
 * **Example** (Make the engine)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { makeTikaAppFileProcessingEngine, TikaAppEngineConfig } from "@beep/tika/TikaTikaapp"
 *
 * const program = makeTikaAppFileProcessingEngine(TikaAppEngineConfig.make({ jarPath: "/opt/tika/tika-app.jar" }))
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category constructors
 */
export const makeTikaAppFileProcessingEngine = Effect.fn("Tika.makeTikaAppFileProcessingEngine")(function* (
  config: TikaAppEngineConfig
): Effect.fn.Return<
  FileProcessingEngineShape,
  never,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path
> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const timeout = Duration.millis(config.timeoutMillis)

  const runTika = Effect.fn("Tika.tikaapp.run")(function* (sourcePath: string): Effect.fn.Return<string, TikaError> {
    const command = ChildProcess.make(config.javaPath, ["-jar", config.jarPath, "-J", "-t", sourcePath], {
      forceKillAfter,
      stdin: "ignore",
      stderr: "ignore",
      stdout: "pipe"
    })

    const result = yield* Effect.scoped(
      spawner.spawn(command).pipe(
        Effect.flatMap((handle) =>
          Effect.all(
            {
              exitCode: handle.exitCode,
              stdout: handle.stdout.pipe(Stream.decodeText(), Stream.mkString)
            },
            { concurrency: "unbounded" }
          )
        )
      )
    ).pipe(
      Effect.tapError((error) =>
        Effect.logDebug("Tika App process failed").pipe(
          Effect.annotateLogs({ "error.type": "PlatformError", "error.kind": spawnFailureKind(error) })
        )
      ),
      Effect.mapError(() => makeTikaError("EngineUnavailable", TikaErrorOptions.make({ cause: "tika spawn failed" })))
    )

    if (result.exitCode !== 0) {
      return yield* makeTikaError("ResponseStatus", TikaErrorOptions.make({ cause: `exit ${result.exitCode}` }))
    }

    return result.stdout
  })

  const extractFromSnapshot = Effect.fn("TikaAppEngine.extractFromSnapshot")(function* (input: {
    readonly bytes: Uint8Array
    readonly operation: ExtractFileOperation
  }): Effect.fn.Return<ExtractionResult, TikaError, Scope.Scope> {
    const { operation } = input
    const directory = yield* Effect.mapError(
      fs.makeTempDirectoryScoped({ prefix: "beep-tika-app-" }),
      snapshotFailure("source snapshot directory failed")
    )
    const sourcePath = path.join(directory, snapshotFileName(operation))
    yield* Effect.mapError(
      fs.writeFile(sourcePath, input.bytes, { flag: "wx", mode: 0o600 }),
      snapshotFailure("source snapshot write failed")
    )
    const stdout = yield* runTika(sourcePath).pipe(
      Effect.timeoutOrElse({
        duration: timeout,
        orElse: () => Effect.fail(makeTikaError("Timeout", TikaErrorOptions.make({})))
      })
    )
    const record = yield* decodeTikaResponseRecord(stdout)
    const text = FileFormatFamily.is.ImageMetadata(operation.format) ? O.none<string>() : readTikaContentText(record)

    return ExtractionResult.make({
      engine: TikaFileProcessingEngineDescriptor.name,
      format: operation.format,
      metadata: stringifyTikaMetadata(record),
      operationId: operation.operationId,
      sourceArtifactId: operation.source.id,
      warnings: [],
      ...getSomesStruct({ text })
    })
  }, Effect.scoped)

  const descriptor: FileProcessingEngineShape["descriptor"] = TikaFileProcessingEngineDescriptor

  const detect: FileProcessingEngineShape["detect"] = TikaFileProcessingEngine.detect

  const exportArchive: FileProcessingEngineShape["exportArchive"] = Effect.fn("TikaAppEngine.exportArchive")(
    function* (operation): Effect.fn.Return<never, FileProcessingOperationError> {
      return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
        artifactId: operation.source.id,
        engine: TikaFileProcessingEngineDescriptor.name,
        format: operation.format,
        message: "tika-app does not export archive children.",
        operationId: operation.operationId
      })
    }
  )

  const extract: FileProcessingEngineShape["extract"] = Effect.fn("TikaAppEngine.extract")(
    function* (operation): Effect.fn.Return<ExtractionResult, FileProcessingOperationError> {
      const bytes = yield* Effect.fromOption(O.fromUndefinedOr(operation.source.bytes), () =>
        FileProcessingOperationError.fromReason("FileExtractionFailed", {
          artifactId: operation.source.id,
          engine: TikaFileProcessingEngineDescriptor.name,
          format: operation.format,
          message: "tika-app extraction requires caller-supplied source bytes.",
          operationId: operation.operationId
        })
      )

      return yield* extractFromSnapshot({ bytes, operation }).pipe(
        Effect.mapError((error) => tikaOperationError(operation, { error, wording: liveWording }))
      )
    }
  )

  return { descriptor, detect, exportArchive, extract }
})
