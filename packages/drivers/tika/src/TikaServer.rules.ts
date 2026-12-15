/**
 * The Tika Server engine of the file-processing capability: extraction through a running Apache Tika Server over
 * HTTP.
 *
 * **Details**
 *
 * The engine sends the caller's bytes to the server's `/rmeta/text` endpoint and reads the first metadata record of
 * its answer. It never reads a file from disk: a file locator is not trusted read authority.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { ExtractionResult } from "@beep/file-processing/Extraction/Extraction"
import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import type { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import type { FileProcessingEngineShape } from "@beep/file-processing/Service/FileProcessingService"
import { FileFormatFamily, FileProcessingEngineDescriptor } from "@beep/file-processing/Strategy/Strategy"
import { getSomesStruct } from "@beep/utils/Option"

import {
  BEEP_TIKA_BASE_URL_ENV,
  BEEP_TIKA_MAX_OUTPUT_BYTES_ENV,
  BEEP_TIKA_TIMEOUT_MILLIS_ENV,
  TIKA_ENGINE_NAME,
  TIKA_SERVER_URL,
  TikaServerEngineConfig
} from "./Tika.config.ts"
import type { TikaError } from "./Tika.errors.ts"
import { makeTikaError, TikaErrorOptions } from "./Tika.errors.ts"
import { TikaFileProcessingEngine, TikaFileProcessingEngineDescriptor } from "./Tika.service.ts"
import { tikaOperationError, TikaOperationErrorWording } from "./TikaErrorTranslation.rules.ts"
import {
  decodeTikaResponseRecord,
  readTikaContentText,
  stringifyTikaMetadata,
  TikaContentText
} from "./TikaResponse.rules.ts"

const versionPath = "/version"
const rmetaPath = "/rmeta/text"
const defaultMediaType = "application/octet-stream"
const headerUnsafePattern = /["\r\n]/g
const textEncoder = new TextEncoder()
const liveWording = TikaOperationErrorWording.make({})

const outOfScopeFormats: ReadonlyArray<FileFormatFamily> = ["Docm", "Xls", "Xlsx"]
const serverExtractionFormats: ReadonlyArray<FileFormatFamily> = [
  "Doc",
  "Docx",
  "Rtf",
  "Html",
  "Xhtml",
  "PdfTextLayer",
  "Eml",
  "Msg",
  "PlainText",
  "Markdown",
  "ImageMetadata"
]

const isSuccessStatus = Num.between({ minimum: 200, maximum: 299 })

const describeServerEngine = (version: O.Option<string>): FileProcessingEngineDescriptor =>
  FileProcessingEngineDescriptor.make({
    capabilities: TikaFileProcessingEngineDescriptor.capabilities,
    engine: TikaFileProcessingEngineDescriptor.engine,
    name: TikaFileProcessingEngineDescriptor.name,
    supportedFormats: TikaFileProcessingEngineDescriptor.supportedFormats,
    ...getSomesStruct({ version })
  })

const contentDisposition = (name: string): string =>
  `attachment; filename="${Str.replace(headerUnsafePattern, "")(name)}"`

const effectiveOutputBudget = (budgets: {
  readonly config: O.Option<number>
  readonly operation: O.Option<number>
}): O.Option<number> =>
  pipe(
    A.getSomes([budgets.config, budgets.operation]),
    A.match({
      onEmpty: () => O.none<number>(),
      onNonEmpty: (present) => O.some(A.min(present, Order.Number))
    })
  )

const unreadableBody = (): TikaError =>
  makeTikaError("ResponseDecoding", TikaErrorOptions.make({ cause: "tika server response body was unreadable" }))

const timedOut = (): Effect.Effect<never, TikaError> => Effect.fail(makeTikaError("Timeout", TikaErrorOptions.make({})))

const readBoundedBody = (input: {
  readonly budget: O.Option<number>
  readonly response: HttpClientResponse.HttpClientResponse
}): Effect.Effect<string, TikaError> =>
  O.match(input.budget, {
    onNone: () => input.response.text.pipe(Effect.mapError(unreadableBody)),
    onSome: (limit) =>
      input.response.stream.pipe(
        Stream.mapError(unreadableBody),
        Stream.mapAccumEffect(
          () => 0,
          (total, chunk: Uint8Array) => {
            const seen = total + chunk.length
            return seen > limit
              ? Effect.fail(
                  makeTikaError(
                    "OutputBudget",
                    TikaErrorOptions.make({ cause: `${seen} bytes exceeds budget ${limit}` })
                  )
                )
              : Effect.succeed([seen, [chunk]] as const)
          }
        ),
        Stream.decodeText(),
        Stream.mkString
      )
  })

const unsupported = (input: {
  readonly message: string
  readonly operation: ExtractFileOperation
}): FileProcessingOperationError =>
  FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
    artifactId: input.operation.source.id,
    engine: TIKA_ENGINE_NAME,
    format: input.operation.format,
    message: input.message,
    operationId: input.operation.operationId
  })

const readSourceBytes = (operation: ExtractFileOperation): Effect.Effect<Uint8Array, FileProcessingOperationError> =>
  pipe(
    O.fromUndefinedOr(operation.source.bytes),
    O.orElse(() => O.map(O.fromUndefinedOr(operation.source.text), (text) => textEncoder.encode(text))),
    Effect.fromOption(() =>
      FileProcessingOperationError.fromReason("FileExtractionFailed", {
        artifactId: operation.source.id,
        engine: TIKA_ENGINE_NAME,
        format: operation.format,
        message:
          "Tika extraction requires caller-supplied bytes or text; file locators are not trusted read authority.",
        operationId: operation.operationId
      })
    )
  )

const configFromEnvironment: Effect.Effect<TikaServerEngineConfig, TikaError> = Effect.gen(function* () {
  const baseUrl = yield* Config.String(BEEP_TIKA_BASE_URL_ENV).pipe(Config.withDefault(TIKA_SERVER_URL))
  const maxOutputBytes = yield* Config.Int(BEEP_TIKA_MAX_OUTPUT_BYTES_ENV).pipe(Config.option)
  const timeoutMillis = yield* Config.Int(BEEP_TIKA_TIMEOUT_MILLIS_ENV).pipe(Config.option)

  return yield* TikaServerEngineConfig.decodeEffect({
    baseUrl,
    ...getSomesStruct({ maxOutputBytes, timeoutMillis })
  })
}).pipe(
  Effect.mapError(() =>
    makeTikaError("Config", TikaErrorOptions.make({ cause: "BEEP_TIKA_* configuration was unreadable" }))
  )
)

/**
 * Make the Tika Server engine for one server configuration.
 *
 * **Details**
 *
 * Making the engine asks the server's `/version` once: the answer, trimmed, becomes the descriptor's version, and no
 * answer leaves it out. Detection is the scaffold engine's. Extraction sends the caller's bytes, or its text encoded
 * as UTF-8, to `/rmeta/text` and reads the first record of the answer; an image yields metadata only. The response
 * body is read within the smaller of the configured and the operation's budgets, and the whole request within the
 * configured timeout. DOCM, XLS and XLSX are refused as out of scope, and archive export is never offered.
 *
 * **Gotchas**
 *
 * A server that is down when the engine is made still gives an engine: its descriptor has no version, and each
 * extraction then fails with `EngineUnavailable`.
 *
 * **Example** (Make the engine)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { TikaServerEngineConfig } from "@beep/tika/TikaConfig"
 * import { makeTikaServerFileProcessingEngine } from "@beep/tika/TikaServer"
 *
 * const program = makeTikaServerFileProcessingEngine(TikaServerEngineConfig.make({}))
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category constructors
 */
export const makeTikaServerFileProcessingEngine = Effect.fn("Tika.makeTikaServerFileProcessingEngine")(function* (
  config: TikaServerEngineConfig
): Effect.fn.Return<FileProcessingEngineShape, never, HttpClient.HttpClient> {
  const client = yield* HttpClient.HttpClient
  const timeout = Duration.millis(config.timeoutMillis)

  const version = yield* client.execute(HttpClientRequest.get(`${config.baseUrl}${versionPath}`)).pipe(
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap((response) => response.text),
    Effect.timeoutOrElse({ duration: timeout, orElse: timedOut }),
    Effect.option,
    Effect.map(O.flatMap(TikaContentText.decodeUnknownOption)),
    Effect.map(O.filter(Str.isNonEmpty))
  )

  const requestRmeta = Effect.fn("TikaServerEngine.requestRmeta")(function* (input: {
    readonly bytes: Uint8Array
    readonly operation: ExtractFileOperation
  }): Effect.fn.Return<string, TikaError> {
    const mediaType = O.match(O.fromUndefinedOr(input.operation.source.mediaType), {
      onNone: () => defaultMediaType,
      onSome: (present): string => present
    })
    const request = HttpClientRequest.put(`${config.baseUrl}${rmetaPath}`, {
      acceptJson: true,
      headers: { "content-disposition": contentDisposition(input.operation.source.name) }
    }).pipe(HttpClientRequest.bodyUint8Array(input.bytes, mediaType))

    const response = yield* client
      .execute(request)
      .pipe(
        Effect.mapError(() =>
          makeTikaError("Transport", TikaErrorOptions.make({ cause: "tika server request failed" }))
        )
      )

    if (!isSuccessStatus(response.status)) {
      return yield* makeTikaError(
        "ResponseStatus",
        TikaErrorOptions.make({ statusCode: S.Natural.make(response.status) })
      )
    }

    return yield* readBoundedBody({
      budget: effectiveOutputBudget({
        config: config.maxOutputBytes,
        operation: O.fromUndefinedOr(input.operation.maxMaterializedBytes)
      }),
      response
    })
  })

  const extractImpl = Effect.fn("TikaServerEngine.extractImpl")(function* (input: {
    readonly bytes: Uint8Array
    readonly operation: ExtractFileOperation
  }): Effect.fn.Return<ExtractionResult, TikaError> {
    const { operation } = input
    const payload = yield* requestRmeta(input).pipe(Effect.timeoutOrElse({ duration: timeout, orElse: timedOut }))
    const record = yield* decodeTikaResponseRecord(payload)
    const text = FileFormatFamily.is.ImageMetadata(operation.format) ? O.none<string>() : readTikaContentText(record)

    return ExtractionResult.make({
      engine: TIKA_ENGINE_NAME,
      format: operation.format,
      metadata: stringifyTikaMetadata(record),
      operationId: operation.operationId,
      sourceArtifactId: operation.source.id,
      warnings: [],
      ...getSomesStruct({ text })
    })
  })

  const descriptor: FileProcessingEngineShape["descriptor"] = describeServerEngine(version)

  const detect: FileProcessingEngineShape["detect"] = TikaFileProcessingEngine.detect

  const exportArchive: FileProcessingEngineShape["exportArchive"] = Effect.fn("TikaServerEngine.exportArchive")(
    function* (operation): Effect.fn.Return<never, FileProcessingOperationError> {
      return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
        artifactId: operation.source.id,
        engine: TIKA_ENGINE_NAME,
        format: operation.format,
        message: "Tika Server does not export archive children.",
        operationId: operation.operationId
      })
    }
  )

  const extract: FileProcessingEngineShape["extract"] = Effect.fn("TikaServerEngine.extract")(
    function* (operation): Effect.fn.Return<ExtractionResult, FileProcessingOperationError> {
      if (A.contains(outOfScopeFormats, operation.format)) {
        return yield* unsupported({
          message: `${operation.format} is classified deterministically but deep extraction is out of scope for V1.`,
          operation
        })
      }

      if (!A.contains(serverExtractionFormats, operation.format)) {
        return yield* unsupported({
          message: `Tika Server extraction does not support ${operation.format}.`,
          operation
        })
      }

      const bytes = yield* readSourceBytes(operation)

      return yield* extractImpl({ bytes, operation }).pipe(
        Effect.tapError((error) =>
          Effect.logDebug("Tika Server extraction failed").pipe(
            Effect.annotateLogs({ "error.type": "TikaError", "error.kind": error.reason })
          )
        ),
        Effect.mapError((error) => tikaOperationError(operation, { error, wording: liveWording }))
      )
    }
  )

  return { descriptor, detect, exportArchive, extract }
})

/**
 * Make the Tika Server engine from the `BEEP_TIKA_*` environment.
 *
 * **Details**
 *
 * `BEEP_TIKA_BASE_URL` defaults to `http://localhost:9998`; `BEEP_TIKA_TIMEOUT_MILLIS` and
 * `BEEP_TIKA_MAX_OUTPUT_BYTES` are read when set. A value that cannot be read or decoded fails with a `Config`
 * error, whose cause names the variables but never their values.
 *
 * **Example** (Make the engine from the environment)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { makeTikaServerFileProcessingEngineFromEnv } from "@beep/tika/TikaServer"
 *
 * Effect.isEffect(makeTikaServerFileProcessingEngineFromEnv()) // => true
 * ```
 *
 * @category constructors
 */
export const makeTikaServerFileProcessingEngineFromEnv = Effect.fn("Tika.makeTikaServerFileProcessingEngineFromEnv")(
  function* (): Effect.fn.Return<FileProcessingEngineShape, TikaError, HttpClient.HttpClient> {
    const config = yield* configFromEnvironment
    return yield* makeTikaServerFileProcessingEngine(config)
  }
)
