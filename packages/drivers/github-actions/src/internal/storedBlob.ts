/**
 * The `get` and `put` members every blob-store backend shares: framing through `BlobEnvelope` over a backend's raw
 * read and write.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import type { BlobEnvelopeError } from "../BlobEnvelope.rules.ts"
import { BlobEnvelope } from "../BlobEnvelope.rules.ts"
import type { BlobStoreError, BlobStoreShape, StoredBlob } from "../BlobStore.service.ts"

/**
 * The `get` member over a backend's raw read: `Option.none()` is a miss, a fetched envelope decodes through `schema`.
 *
 * **Example** (A store that always misses)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * import { framedGet } from "./storedBlob.ts"
 *
 * const get = framedGet(() => Effect.succeedNone)
 * get("key", S.String).pipe(Effect.runSync, O.isNone) // => true
 * ```
 *
 * @category constructors
 */
export const framedGet = (
  fetch: (key: string) => Effect.Effect<O.Option<Uint8Array>, BlobStoreError>
): BlobStoreShape["get"] =>
  dual(
    2,
    Effect.fn("BlobStore.get")(function* <A, I>(
      key: string,
      schema: S.Codec<A, I>
    ): Effect.fn.Return<O.Option<StoredBlob<A>>, BlobStoreError | BlobEnvelopeError> {
      const bytes = yield* fetch(key)
      if (O.isNone(bytes)) {
        return O.none<StoredBlob<A>>()
      }
      const blob = yield* Effect.fromResult(BlobEnvelope.decodeResult(bytes.value, schema))
      return O.some(blob)
    })
  )

/**
 * One framed blob on its way to a backend's raw write: the key and the envelope's bytes.
 *
 * @category models
 */
export interface FramedEntry {
  /** The key the blob is stored under. */
  readonly key: string
  /** The blob already framed by `BlobEnvelope`. */
  readonly framed: Uint8Array
}

/**
 * The `put` member over a backend's raw write: the blob is framed through `schema` before any byte moves, so an
 * unencodable value never reaches the store.
 *
 * **Example** (A store that discards writes)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Exit from "effect/Exit"
 * import * as S from "effect/Schema"
 *
 * import { framedPut } from "./storedBlob.ts"
 *
 * const put = framedPut(() => Effect.void)
 * put("key", { metadata: "m", body: new Uint8Array([1]) }, S.String).pipe(Effect.runSyncExit, Exit.isSuccess) // => true
 * ```
 *
 * @category constructors
 */
export const framedPut = (write: (entry: FramedEntry) => Effect.Effect<void, BlobStoreError>): BlobStoreShape["put"] =>
  dual(
    3,
    Effect.fn("BlobStore.put")(function* <A, I>(
      key: string,
      blob: StoredBlob<A>,
      schema: S.Codec<A, I>
    ): Effect.fn.Return<void, BlobStoreError | BlobEnvelopeError> {
      const framed = yield* Effect.fromResult(BlobEnvelope.encodeResult(blob.metadata, blob.body, schema))
      yield* write({ key, framed })
    })
  )
