/**
 * The refusal both libpff engines give an archive export that is not of a PST file.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import type { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"
import { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"

/**
 * Succeeds when the operation exports a PST archive, else fails with `UnsupportedFileFormat`, naming the exporting
 * tool in the message.
 *
 * @category programs
 */
export const requirePstArchive = (input: {
  readonly engine: string
  readonly operation: ExportArchiveOperation
  readonly tool: string
}): Effect.Effect<void, FileProcessingOperationError> =>
  FileFormatFamily.is.Pst(input.operation.format)
    ? Effect.void
    : Effect.fail(
        FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
          artifactId: input.operation.source.id,
          engine: input.engine,
          format: input.operation.format,
          message: `${input.tool} only exports PST archives, not ${input.operation.format}.`,
          operationId: input.operation.operationId
        })
      )
