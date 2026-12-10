/**
 * Pure RFC 7578 multipart/form-data encoder for QuickBooks Online attachment uploads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { UnknownValue } from "@beep/schema/Wire"

import { QuickBooksDecodeError } from "../QuickBooksError.errors.ts"
import type { QuickBooksAttachableUploadPart } from "../QuickBooksModel.schema.ts"

const encoder = new TextEncoder()

const padIndex = (index: number): string => (index < 10 ? `0${index}` : String(index))

const concatBytes = (chunks: ReadonlyArray<Uint8Array>): Uint8Array => {
  const total = A.reduce(chunks, 0, (sum, chunk) => sum + chunk.byteLength)
  const output = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.byteLength
  }
  return output
}

/**
 * Builds a deterministic multipart/form-data body carrying file_metadata_NN and file_content_NN parts.
 *
 * @category formatting
 */
export const encodeAttachableMultipart = Effect.fn("QuickBooksMultipart.encode")(function* (input: {
  readonly operationId: string
  readonly boundary: string
  readonly parts: ReadonlyArray<QuickBooksAttachableUploadPart>
}): Effect.fn.Return<{ readonly contentType: string; readonly body: Uint8Array }, QuickBooksDecodeError> {
  const chunks: Array<Uint8Array> = []
  const pushText = (text: string): void => {
    chunks.push(encoder.encode(text))
  }

  for (const [index, part] of input.parts.entries()) {
    const suffix = padIndex(index + 1)
    if (O.isSome(part.metadata)) {
      const metadataJson = yield* UnknownValue.FromJson.encodeEffect(part.metadata.value).pipe(
        Effect.mapError(() =>
          QuickBooksDecodeError.make({
            operationId: input.operationId,
            message: `Failed encoding multipart metadata JSON for ${input.operationId}`
          })
        )
      )
      pushText(`--${input.boundary}\r\n`)
      pushText(`Content-Disposition: form-data; name="file_metadata_${suffix}"; filename="metadata_${suffix}.json"\r\n`)
      pushText("Content-Type: application/json\r\n\r\n")
      pushText(metadataJson)
      pushText("\r\n")
    }
    pushText(`--${input.boundary}\r\n`)
    pushText(`Content-Disposition: form-data; name="file_content_${suffix}"; filename="${part.fileName}"\r\n`)
    pushText(`Content-Type: ${part.contentType}\r\n`)
    pushText("Content-Transfer-Encoding: binary\r\n\r\n")
    chunks.push(part.bytes)
    pushText("\r\n")
  }

  pushText(`--${input.boundary}--\r\n`)
  return {
    contentType: `multipart/form-data; boundary=${input.boundary}`,
    body: concatBytes(chunks)
  }
})
