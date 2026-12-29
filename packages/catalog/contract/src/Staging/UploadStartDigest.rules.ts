/**
 * Works out the digest of an upload's start. A begin sent again must reach the same text, and a begin for another
 * file under the same key must not.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { sha256 } from "../internal/sha256.ts"
import { UploadStart } from "./Upload.payload.ts"
import { UploadStartDigest } from "./values/UploadStartDigest.value.ts"

const written = S.encodeEffect(S.fromJsonString(UploadStart))

/**
 * The digest of an upload's start: its key, its head and its counts
 *
 * **Details**
 *
 * The start is written as JSON, in the order its schema declares the fields, and hashed with SHA-256.
 *
 * **Gotchas**
 *
 * The start holds no row, so the digest cannot show that a piece of the file changed. Read every retry from the same
 * saved file.
 *
 * A change to the start's fields, or to their order, changes every digest. Give it a new version then.
 *
 * @category converting
 */
export const uploadStartDigest = Effect.fnUntraced(function* (
  start: UploadStart
): Effect.fn.Return<UploadStartDigest, S.SchemaError, Digest.Digest> {
  const text = yield* written(start)
  const hash = yield* sha256(text)
  return UploadStartDigest.make(`v1:${hash}`)
})
