/**
 * The unsupported-format failure every Tika engine reports.
 *
 * @packageDocumentation
 */

import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import type { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"

import { TIKA_ENGINE_NAME } from "../Tika.config.ts"

/**
 * The operation failure of a Tika engine asked for a format it does not read, with the reason in words.
 *
 * @category constructors
 */
export const unsupported = (input: {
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
