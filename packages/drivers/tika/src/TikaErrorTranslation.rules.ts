/**
 * Translation from technical Tika driver failures to file-processing operation errors.
 *
 * **Details**
 *
 * Every Tika engine passes its failures through this module, so no transport, process or response error escapes the
 * operation contract.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import type { FileProcessingOperationErrorReason } from "@beep/file-processing/Operation/Operation"
import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import type { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import { getSomesStruct } from "@beep/utils/Option"

import { TIKA_ENGINE_NAME } from "./Tika.config.ts"
import type { TikaError } from "./Tika.errors.ts"
import { TikaErrorReason } from "./Tika.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * Message reported when no Tika runtime can be reached on this host.
 *
 * **Example** (Read the unavailable message)
 *
 * ```ts
 * import { TIKA_ENGINE_UNAVAILABLE_MESSAGE } from "@beep/tika/TikaErrorTranslation"
 *
 * TIKA_ENGINE_UNAVAILABLE_MESSAGE // => "The Tika runtime is not available on this host."
 * ```
 *
 * @category constants
 */
export const TIKA_ENGINE_UNAVAILABLE_MESSAGE = "The Tika runtime is not available on this host."

/**
 * Engine-unavailable message emitted by the scaffold engine.
 *
 * **Details**
 *
 * The scaffold engine predates the live Tika engines and keeps its own wording, so the errors it emits stay stable.
 *
 * @category constants
 */
export const TIKA_SCAFFOLD_ENGINE_UNAVAILABLE_MESSAGE =
  "Tika extraction is deferred because no Tika runtime is configured for this proof."

const extractionFailedMessage = "Tika extraction failed inside the driver boundary."

const unsupportedMediaTypeStatus = S.Natural.make(415)

/**
 * Message wording a Tika engine reports for each translated failure.
 *
 * **Details**
 *
 * The unavailable-engine message defaults to the live engines' wording; the scaffold engine supplies its own.
 *
 * **Example** (Take the live wording)
 *
 * ```ts
 * import { TikaOperationErrorWording } from "@beep/tika/TikaErrorTranslation"
 *
 * TikaOperationErrorWording.make({}).engineUnavailableMessage // => "The Tika runtime is not available on this host."
 * ```
 *
 * @see {@link TikaOperationErrorWording.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TikaOperationErrorWording extends S.Opaque<TikaOperationErrorWording, { readonly brand: unique symbol }>()(
  S.Struct({
    engineUnavailableMessage: S.String.pipe(S.withConstructorDefault(Effect.succeed(TIKA_ENGINE_UNAVAILABLE_MESSAGE)))
  }).pipe(
    $I.annotate("TikaOperationErrorWording", {
      description: "Message wording a Tika engine reports for each translated failure."
    })
  )
) {}

export declare namespace TikaOperationErrorWording {
  /**
   * Encoded representation of {@link TikaOperationErrorWording}.
   *
   * @see {@link TikaOperationErrorWording} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly engineUnavailableMessage: string
  }
}

/**
 * A Tika error and the wording its translation reports.
 *
 * @category models
 */
export interface TikaOperationErrorTranslation {
  readonly error: TikaError
  readonly wording: TikaOperationErrorWording
}

interface TranslatedFailure {
  readonly details: O.Option<R.ReadonlyRecord<string, string>>
  readonly message: string
  readonly reason: FileProcessingOperationErrorReason
}

const failure = (plain: Omit<TranslatedFailure, "details">): TranslatedFailure => ({
  details: O.none(),
  message: plain.message,
  reason: plain.reason
})

const extractionFailed = (error: TikaError): TranslatedFailure => ({
  details: O.map(error.cause, (cause) => ({ cause })),
  message: extractionFailedMessage,
  reason: "FileExtractionFailed"
})

const translate = ({ error, wording }: TikaOperationErrorTranslation): TranslatedFailure =>
  TikaErrorReason.match(error.reason, {
    Config: () => failure({ message: "Tika configuration could not be resolved.", reason: "EngineUnavailable" }),
    EngineUnavailable: () => failure({ message: wording.engineUnavailableMessage, reason: "EngineUnavailable" }),
    OutputBudget: () =>
      failure({ message: "Tika extraction exceeded the configured output budget.", reason: "OutputLimitExceeded" }),
    ResponseDecoding: () => extractionFailed(error),
    ResponseStatus: () =>
      pipe(error.statusCode, O.contains(unsupportedMediaTypeStatus))
        ? failure({ message: "Tika rejected the media type of this source.", reason: "UnsupportedFileFormat" })
        : extractionFailed(error),
    Timeout: () => failure({ message: "Tika extraction timed out.", reason: "OperationTimedOut" }),
    Transport: () => failure({ message: "The Tika runtime could not be reached.", reason: "EngineUnavailable" })
  })

/**
 * Translate a technical Tika error into a file-processing operation error.
 *
 * **Details**
 *
 * Configuration, missing-runtime and transport failures become `EngineUnavailable`, a timeout `OperationTimedOut`,
 * a budget overrun `OutputLimitExceeded`, and an undecodable response or a failing status `FileExtractionFailed`,
 * carrying the sanitized cause in `details` when one was kept. A 415 status becomes `UnsupportedFileFormat`. The
 * wording changes only the unavailable-engine message.
 *
 * @category converting
 */
export const tikaOperationError: {
  /**
   * Data-last: the error with its wording, then the operation.
   *
   * **Example** (Translate a timeout in a pipe)
   *
   * ```ts
   * import { tikaOperationError, TikaOperationErrorWording } from "@beep/tika/TikaErrorTranslation"
   * import { makeTikaError, TikaErrorOptions } from "@beep/tika/TikaError"
   *
   * const translate = tikaOperationError({
   *   error: makeTikaError("Timeout", TikaErrorOptions.make({})),
   *   wording: TikaOperationErrorWording.make({})
   * })
   * typeof translate // => "function"
   * ```
   */
  (translation: TikaOperationErrorTranslation): (operation: ExtractFileOperation) => FileProcessingOperationError
  /**
   * Data-first: the operation, then the error with its wording.
   *
   * **Example** (Translate a rejected media type)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
   * import { tikaOperationError, TikaOperationErrorWording } from "@beep/tika/TikaErrorTranslation"
   * import { makeTikaError, TikaErrorOptions } from "@beep/tika/TikaError"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const operation = Effect.runSync(
   *   ExtractFileOperation.decodeUnknownEffect({
   *     format: "Docx",
   *     operationId: `operation:${hex}`,
   *     operationKind: "Extract",
   *     preference: { engine: "Tika" },
   *     source: {
   *       digest: `sha256:${hex}`,
   *       extension: "docx",
   *       id: `artifact:${hex}`,
   *       locator: { kind: "Synthetic", value: "letter.docx" },
   *       name: "letter.docx",
   *       relativePath: "letter.docx",
   *       sizeBytes: 128
   *     }
   *   })
   * )
   * tikaOperationError(operation, {
   *   error: makeTikaError("ResponseStatus", TikaErrorOptions.make({ statusCode: S.Natural.make(415) })),
   *   wording: TikaOperationErrorWording.make({})
   * }).reason // => "UnsupportedFileFormat"
   * ```
   */
  (operation: ExtractFileOperation, translation: TikaOperationErrorTranslation): FileProcessingOperationError
} = dual(
  2,
  (operation: ExtractFileOperation, translation: TikaOperationErrorTranslation): FileProcessingOperationError => {
    const translated = translate(translation)
    return FileProcessingOperationError.fromReason(translated.reason, {
      artifactId: operation.source.id,
      engine: TIKA_ENGINE_NAME,
      format: operation.format,
      message: translated.message,
      operationId: operation.operationId,
      ...getSomesStruct({ details: translated.details })
    })
  }
)
