/**
 * Arbitraries for the descent schemas whose fields hold live `PlatformError` values, which no schema can generate on
 * its own.
 *
 * @packageDocumentation
 */

import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { DescendError, UnreadableDirectory } from "@beep/walker/Descend"

const ReasonSample = S.Literals(["PermissionDenied", "Unknown", "NotFound"])

/** Unreadable-directory fields with an arbitrary for the original filesystem cause. */
export const unreadableDirectorySample = UnreadableDirectory.mapFields((fields) => ({
  ...fields,
  cause: fields.cause.annotate({
    toCodecArbitrary: () =>
      S.link<PlatformError.PlatformError>()(ReasonSample, {
        decode: SchemaGetter.transform((reason) =>
          MemoryFileSystem.failure(reason, { method: "readDirectory", path: "/generated" })
        ),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
}))

const descendErrorFields = DescendError.mapFields((fields) => ({
  ...fields,
  cause: S.optionalKey(unreadableDirectorySample.fields.cause)
}))

/** Generates actual DescendError instances, including optional filesystem causes, in nested unions. */
export const descendErrorSample = S.declare(S.is(DescendError), {
  toCodecArbitrary: () =>
    S.link<DescendError>()(descendErrorFields, {
      decode: SchemaGetter.transform((fields) => DescendError.make(fields)),
      encode: SchemaGetter.forbiddenEncoding
    })
})
