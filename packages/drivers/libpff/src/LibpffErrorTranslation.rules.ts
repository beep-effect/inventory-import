/**
 * Translation from technical libpff driver failures to file-processing operation errors.
 *
 * **Details**
 *
 * Every libpff engine passes its failures through this module, so no process, filesystem or libpff error escapes
 * the operation contract.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import type { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"

import type { LibpffError } from "./Libpff.errors.ts"
import { LibpffErrorReason } from "./Libpff.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * Engine name reported by every libpff engine descriptor and operation error.
 *
 * **Example** (Read the engine name)
 *
 * ```ts
 * import { LIBPFF_ENGINE_NAME } from "@beep/libpff/LibpffErrorTranslation"
 *
 * LIBPFF_ENGINE_NAME // => "libpff"
 * ```
 *
 * @category constants
 */
export const LIBPFF_ENGINE_NAME = "libpff"

/**
 * Message reported when a live pffexport runtime cannot be reached.
 *
 * **Example** (Read the unavailable message)
 *
 * ```ts
 * import { LIBPFF_ENGINE_UNAVAILABLE_MESSAGE } from "@beep/libpff/LibpffErrorTranslation"
 *
 * LIBPFF_ENGINE_UNAVAILABLE_MESSAGE // => "pffexport is not available on this host."
 * ```
 *
 * @category constants
 */
export const LIBPFF_ENGINE_UNAVAILABLE_MESSAGE = "pffexport is not available on this host."

/**
 * Engine-unavailable message emitted by the scaffold engine.
 *
 * **Details**
 *
 * The scaffold engine predates the live pffexport engine and keeps its own wording, so the errors it emits stay
 * stable.
 *
 * @category constants
 */
export const LIBPFF_SCAFFOLD_ENGINE_UNAVAILABLE_MESSAGE =
  "libpff export is deferred because no libpff runtime is configured for this proof."

/**
 * Timeout message emitted by the scaffold engine.
 *
 * @category constants
 */
export const LIBPFF_SCAFFOLD_TIMEOUT_MESSAGE = "libpff export timed out."

/**
 * Export-failed message emitted by the scaffold engine.
 *
 * @category constants
 */
export const LIBPFF_SCAFFOLD_EXPORT_FAILED_MESSAGE = "libpff export failed inside the driver boundary."

const outputLimitMessage = "libpff export exceeded the configured materialization limit."

/**
 * Message wording a libpff engine reports for each translated failure.
 *
 * **Details**
 *
 * Each message defaults to the live pffexport engine's wording; the scaffold engine supplies its own.
 *
 * **Example** (Take the live wording)
 *
 * ```ts
 * import { LibpffOperationErrorWording } from "@beep/libpff/LibpffErrorTranslation"
 *
 * LibpffOperationErrorWording.make({}).timeoutMessage // => "pffexport timed out while exporting the archive."
 * ```
 *
 * @see {@link LibpffOperationErrorWording.Encoded} for fields such as `engineUnavailableMessage` and `exportFailedMessage`
 * @category models
 */
export class LibpffOperationErrorWording extends S.Opaque<
  LibpffOperationErrorWording,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    engineUnavailableMessage: S.String.pipe(
      S.withConstructorDefault(Effect.succeed(LIBPFF_ENGINE_UNAVAILABLE_MESSAGE))
    ),
    exportFailedMessage: S.String.pipe(
      S.withConstructorDefault(Effect.succeed("pffexport failed while exporting the archive."))
    ),
    timeoutMessage: S.String.pipe(
      S.withConstructorDefault(Effect.succeed("pffexport timed out while exporting the archive."))
    )
  }).pipe(
    $I.annotate("LibpffOperationErrorWording", {
      description: "Message wording a libpff engine reports for each translated failure."
    })
  )
) {}

export declare namespace LibpffOperationErrorWording {
  /**
   * Encoded representation of {@link LibpffOperationErrorWording}.
   *
   * @see {@link LibpffOperationErrorWording} for the schema that checks fields such as `engineUnavailableMessage` and `exportFailedMessage`
   * @category models
   */
  export interface Encoded {
    readonly engineUnavailableMessage: string
    readonly exportFailedMessage: string
    readonly timeoutMessage: string
  }
}

/**
 * A libpff error and the wording its translation reports.
 *
 * @category models
 */
export interface LibpffOperationErrorTranslation {
  readonly error: LibpffError
  readonly wording: LibpffOperationErrorWording
}

const operationErrorContext = (operation: ExportArchiveOperation) => ({
  artifactId: operation.source.id,
  engine: LIBPFF_ENGINE_NAME,
  format: operation.format,
  operationId: operation.operationId
})

const processDetails = (error: LibpffError) => {
  const details = R.getSomes({
    exitCode: O.map(error.exitCode, (exitCode) => `${exitCode}`),
    processClassification: error.processClassification
  })
  return R.isEmptyRecord(details) ? {} : { details }
}

/**
 * Translate a technical libpff error into a file-processing operation error.
 *
 * **Details**
 *
 * A missing runtime becomes `EngineUnavailable`, a timeout `OperationTimedOut`, a budget overrun
 * `OutputLimitExceeded`, and a configuration or process failure `ArchiveExportFailed`, carrying the exit code and
 * the process classification in `details` when either was available. The wording changes only the message text:
 * every caller gets the same reason and details for the same failure.
 *
 * @category converting
 */
export const libpffOperationError: {
  /**
   * Data-last: the error with its wording, then the operation.
   *
   * **Example** (Translate a timeout in a pipe)
   *
   * ```ts
   * import { libpffOperationError, LibpffOperationErrorWording } from "@beep/libpff/LibpffErrorTranslation"
   * import { LibpffErrorOptions, makeLibpffError } from "@beep/libpff/LibpffError"
   *
   * const translate = libpffOperationError({
   *   error: makeLibpffError("Timeout", LibpffErrorOptions.make({})),
   *   wording: LibpffOperationErrorWording.make({})
   * })
   * typeof translate // => "function"
   * ```
   */
  (translation: LibpffOperationErrorTranslation): (operation: ExportArchiveOperation) => FileProcessingOperationError
  /**
   * Data-first: the operation, then the error with its wording.
   *
   * **Example** (Translate a timeout)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"
   * import { libpffOperationError, LibpffOperationErrorWording } from "@beep/libpff/LibpffErrorTranslation"
   * import { LibpffErrorOptions, makeLibpffError } from "@beep/libpff/LibpffError"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const operation = Effect.runSync(
   *   ExportArchiveOperation.decodeUnknownEffect({
   *     format: "Pst",
   *     operationId: `operation:${hex}`,
   *     operationKind: "ExportArchive",
   *     preference: { engine: "Libpff" },
   *     source: {
   *       digest: `sha256:${hex}`,
   *       extension: "pst",
   *       id: `artifact:${hex}`,
   *       locator: { kind: "Synthetic", value: "mailbox.pst" },
   *       name: "mailbox.pst",
   *       relativePath: "mailbox.pst",
   *       sizeBytes: 128
   *     }
   *   })
   * )
   * libpffOperationError(operation, {
   *   error: makeLibpffError("Timeout", LibpffErrorOptions.make({})),
   *   wording: LibpffOperationErrorWording.make({})
   * }).reason // => "OperationTimedOut"
   * ```
   */
  (operation: ExportArchiveOperation, translation: LibpffOperationErrorTranslation): FileProcessingOperationError
} = dual(
  2,
  (
    operation: ExportArchiveOperation,
    { error, wording }: LibpffOperationErrorTranslation
  ): FileProcessingOperationError =>
    LibpffErrorReason.match(error.reason, {
      Config: () =>
        FileProcessingOperationError.fromReason("ArchiveExportFailed", {
          ...operationErrorContext(operation),
          ...processDetails(error),
          message: wording.exportFailedMessage
        }),
      EngineUnavailable: () =>
        FileProcessingOperationError.fromReason("EngineUnavailable", {
          ...operationErrorContext(operation),
          message: wording.engineUnavailableMessage
        }),
      OutputLimit: () =>
        FileProcessingOperationError.fromReason("OutputLimitExceeded", {
          ...operationErrorContext(operation),
          message: outputLimitMessage
        }),
      Process: () =>
        FileProcessingOperationError.fromReason("ArchiveExportFailed", {
          ...operationErrorContext(operation),
          ...processDetails(error),
          message: wording.exportFailedMessage
        }),
      Timeout: () =>
        FileProcessingOperationError.fromReason("OperationTimedOut", {
          ...operationErrorContext(operation),
          message: wording.timeoutMessage
        })
    })
)
