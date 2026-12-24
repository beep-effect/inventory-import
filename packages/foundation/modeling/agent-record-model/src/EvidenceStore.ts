/**
 * The port that keeps the record: objects put once under a key and never overwritten, read back, listed by prefix,
 * and deleted only by an erase, which leaves a tombstone.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { EvidenceMissing, EvidenceRefused } from "./AgentRecord.errors.ts"
import { ObjectKey, Tombstone } from "./Evidence.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One object to keep
 *
 * **Details**
 *
 * One object to keep: its key and its bytes.
 *
 * @see {@link StoredObject.Encoded} for the `key` and `bytes` fields
 * @category models
 */
export class StoredObject extends S.Opaque<StoredObject, { readonly brand: unique symbol }>()(
  S.Struct({
    key: ObjectKey.pipe(S.annotateKey({ description: "Where it is kept" })),
    bytes: S.Uint8Array.pipe(S.annotateKey({ description: "What is kept" }))
  }).pipe($I.annotate("StoredObject", { description: "One object to keep" }))
) {}

export declare namespace StoredObject {
  /**
   * `StoredObject` on the wire.
   *
   * @see {@link StoredObject} for the schema that checks the `key` and `bytes` fields
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly bytes: Uint8Array
  }
}

/**
 * The objects to delete, and their tombstone
 *
 * **Details**
 *
 * An erase: the objects to delete, and the tombstone that says what went and why.
 *
 * @see {@link EraseRequest.Encoded} for the `keys` and `tombstone` fields
 * @category models
 */
export class EraseRequest extends S.Opaque<EraseRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    keys: S.Array(ObjectKey).pipe(S.annotateKey({ description: "The objects to delete" })),
    tombstone: Tombstone.pipe(S.annotateKey({ description: "What was erased and why, kept in their place" }))
  }).pipe($I.annotate("EraseRequest", { description: "The objects to delete, and their tombstone" }))
) {}

export declare namespace EraseRequest {
  /**
   * `EraseRequest` on the wire.
   *
   * @see {@link EraseRequest} for the schema that checks the `keys` and `tombstone` fields
   * @category models
   */
  export interface Encoded {
    readonly keys: ReadonlyArray<string>
    readonly tombstone: Tombstone.Encoded
  }
}

/**
 * What the store of evidence does.
 *
 * @category services
 */
export interface EvidenceStoreShape {
  /** Keeps an object; a key that already holds one is refused, since the record is append only. */
  readonly put: (object: StoredObject) => Effect.Effect<void, EvidenceRefused>
  /** The bytes kept under a key. */
  readonly get: (key: ObjectKey) => Effect.Effect<Uint8Array, EvidenceMissing>
  /** The keys kept under a prefix. */
  readonly list: (prefix: string) => Effect.Effect<ReadonlyArray<ObjectKey>>
  /** Deletes the objects named and keeps the tombstone; refused under a token that may only write. */
  readonly erase: (request: EraseRequest) => Effect.Effect<void, EvidenceRefused>
}

/**
 * The store of evidence: the record itself.
 *
 * @category services
 */
export class EvidenceStore extends Context.Service<EvidenceStore, EvidenceStoreShape>()($I.id("EvidenceStore")) {}
