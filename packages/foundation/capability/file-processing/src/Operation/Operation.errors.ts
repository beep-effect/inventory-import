/**
 * File-processing operation failures.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ArtifactId, OperationId } from "../Artifact/Artifact.schema.ts"
import { FileFormatFamily } from "../Strategy/Strategy.schema.ts"
import { $I } from "../internal/identity.ts"

/**
 * Operation-level failure reasons that hide driver, process, HTTP, and filesystem implementation details.
 *
 * **Example** (Check a failure reason)
 *
 * ```ts
 * import { FileProcessingOperationErrorReason } from "@beep/file-processing/Operation/Operation"
 *
 * FileProcessingOperationErrorReason.is.EngineUnavailable("EngineUnavailable") // => true
 * ```
 *
 * @see {@link FileProcessingOperationErrorReason.Encoded} for the input alternatives including `"FileDetectionFailed"` and `"UnsupportedFileFormat"`
 * @category models
 */
export const FileProcessingOperationErrorReason = LiteralKit([
  "FileDetectionFailed",
  "UnsupportedFileFormat",
  "FileExtractionFailed",
  "ArchiveExportFailed",
  "EngineUnavailable",
  "OperationTimedOut",
  "OutputLimitExceeded"
]).pipe(
  $I.annotate("FileProcessingOperationErrorReason", {
    description:
      "Operation-level failure reasons that hide driver, process, HTTP, and filesystem implementation details."
  })
)

export type FileProcessingOperationErrorReason = typeof FileProcessingOperationErrorReason.Type

export declare namespace FileProcessingOperationErrorReason {
  /**
   * Encoded representation of {@link FileProcessingOperationErrorReason}.
   *
   * @see {@link FileProcessingOperationErrorReason} for the schema that distinguishes the cases including `"FileDetectionFailed"` and `"UnsupportedFileFormat"`
   * @category models
   */
  export type Encoded =
    | "FileDetectionFailed"
    | "UnsupportedFileFormat"
    | "FileExtractionFailed"
    | "ArchiveExportFailed"
    | "EngineUnavailable"
    | "OperationTimedOut"
    | "OutputLimitExceeded"
}

/**
 * Sanitized operation-level error exposed by the file-processing capability boundary.
 *
 * **Example** (Make an error from a reason)
 *
 * ```ts
 * import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
 *
 * const error = FileProcessingOperationError.fromReason("EngineUnavailable", {
 *   message: "No extraction engine is available"
 * })
 * error.reason // => "EngineUnavailable"
 * ```
 *
 * @see {@link FileProcessingOperationError.Encoded} for fields such as `_tag` and `artifactId`
 * @category errors
 */
export class FileProcessingOperationError extends S.TaggedError<
  FileProcessingOperationError,
  { readonly brand: unique symbol }
>($I.id("FileProcessingOperationError"))(
  "FileProcessingOperationError",
  {
    artifactId: S.optionalKey(ArtifactId),
    details: S.optionalKey(S.Record(S.String, S.String)),
    engine: S.optionalKey(S.String),
    format: S.optionalKey(FileFormatFamily),
    message: S.String,
    operationId: S.optionalKey(OperationId),
    reason: FileProcessingOperationErrorReason
  },
  {
    description: "Sanitized operation-level error exposed by the file-processing capability boundary."
  }
) {
  /** Whether a value is a file-processing operation error. */
  static readonly is = S.is(this)

  /** Create an operation error from a reason and sanitized context. */
  static readonly fromReason: {
    /**
     * Data-first. The reason, then the sanitized context.
     *
     * **Example** (Report a missing engine)
     *
     * ```ts
     * import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
     *
     * FileProcessingOperationError.fromReason("EngineUnavailable", { engine: "apache-tika", message: "Tika is down" })
     *   .engine // => "apache-tika"
     * ```
     */
    (
      reason: FileProcessingOperationErrorReason,
      options: {
        readonly artifactId?: ArtifactId
        readonly details?: { readonly [key: string]: string }
        readonly engine?: string
        readonly format?: FileFormatFamily
        readonly message: string
        readonly operationId?: OperationId
      }
    ): FileProcessingOperationError
    /**
     * Data-last. Fix the context, then name the reason.
     *
     * **Example** (Reuse one context for a timeout)
     *
     * ```ts
     * import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
     *
     * const withContext = FileProcessingOperationError.fromReason({ message: "The engine did not answer in time" })
     * withContext("OperationTimedOut").reason // => "OperationTimedOut"
     * ```
     */
    (options: {
      readonly artifactId?: ArtifactId
      readonly details?: { readonly [key: string]: string }
      readonly engine?: string
      readonly format?: FileFormatFamily
      readonly message: string
      readonly operationId?: OperationId
    }): (reason: FileProcessingOperationErrorReason) => FileProcessingOperationError
  } = dual(
    2,
    (
      reason: FileProcessingOperationErrorReason,
      options: {
        readonly artifactId?: ArtifactId
        readonly details?: R.ReadonlyRecord<string, string>
        readonly engine?: string
        readonly format?: FileFormatFamily
        readonly message: string
        readonly operationId?: OperationId
      }
    ): FileProcessingOperationError => FileProcessingOperationError.make({ ...options, reason })
  )
}

export declare namespace FileProcessingOperationError {
  /**
   * Encoded representation of {@link FileProcessingOperationError}.
   *
   * @see {@link FileProcessingOperationError} for the schema that checks fields such as `_tag` and `artifactId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FileProcessingOperationError"
    readonly artifactId?: ArtifactId.Encoded
    readonly details?: { readonly [key: string]: string }
    readonly engine?: string
    readonly format?: FileFormatFamily.Encoded
    readonly message: string
    readonly operationId?: OperationId.Encoded
    readonly reason: FileProcessingOperationErrorReason.Encoded
  }
}
