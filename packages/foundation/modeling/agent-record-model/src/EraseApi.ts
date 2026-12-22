/**
 * The private erase protocol journals a checked change set before touching evidence.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Sha256 } from "./Common.schema.ts"
import { Erased, Manifest } from "./Evidence.schema.ts"
import { $I } from "./internal/identity.ts"

const evidencePath = S.String.check(
  S.isPattern(
    /^evidence\/[a-zA-Z0-9-]+\/[a-z0-9-]+\/\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[a-f0-9]{6}\/(?:manifest\.json|receipts\.json|segments\/[a-f0-9]{64}\.seg)$/
  )
)

/**
 * A checked deletion or a retained manifest
 *
 * **Details**
 *
 * A replacement exists only for a manifest that still describes surviving files.
 *
 * @see {@link EraseEdit.Encoded} for fields such as `key` and `before`
 * @see {@link Manifest} for the file list retained after a partial deletion
 * @category models
 */
export class EraseEdit extends S.Opaque<EraseEdit, { readonly brand: unique symbol }>()(
  S.Struct({
    key: evidencePath,
    before: Sha256,
    retained: S.optionalKey(Manifest)
  }).pipe($I.annotate("EraseEdit", { description: "A checked deletion or a retained manifest" }))
) {}
export declare namespace EraseEdit {
  /**
   * The object key, expected digest and optional replacement manifest sent to the erase API.
   *
   * @see {@link EraseEdit} for the schema that checks fields such as `key` and `before`
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly before: string
    readonly retained?: Manifest.Encoded
  }
}

/**
 * The evidence changes for one recoverable erase
 *
 * **Details**
 *
 * The operator identity is attached by the Worker using its credential binding.
 *
 * @see {@link EraseBatch.Encoded} for fields such as `operation` and `request`
 * @see {@link EraseEdit} for the changes listed in `edits`
 * @category models
 */
export class EraseBatch extends S.Opaque<EraseBatch, { readonly brand: unique symbol }>()(
  S.Struct({
    operation: Sha256,
    request: Sha256,
    revision: Sha256,
    erased: Erased,
    reason: S.NonEmptyString,
    edits: S.NonEmptyArray(EraseEdit)
  }).pipe($I.annotate("EraseBatch", { description: "The evidence changes for one recoverable erase" }))
) {
  static readonly FromJson = S.fromJsonString(EraseBatch).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}
export declare namespace EraseBatch {
  /**
   * The request body that identifies an erase and lists the checked edits to apply.
   *
   * @see {@link EraseBatch} for the schema that checks fields such as `operation` and `request`
   * @category models
   */
  export interface Encoded {
    readonly operation: string
    readonly request: string
    readonly revision: string
    readonly erased: Erased.Encoded
    readonly reason: string
    readonly edits: A.NonEmptyReadonlyArray<EraseEdit.Encoded>
  }
}

/**
 * The active erase operation and its request fingerprint
 *
 * **Details**
 *
 * An active operation can be resumed by the same command after an interrupted write or rebuild.
 *
 * @see {@link EraseStatus.Encoded} for fields such as `operation` and `request`
 * @see {@link EraseBatch} for the resumable operation identified by this status
 * @category models
 */
export class EraseStatus extends S.Opaque<EraseStatus, { readonly brand: unique symbol }>()(
  S.Struct({ operation: S.optionalKey(Sha256), request: S.optionalKey(Sha256), revision: S.optionalKey(Sha256) }).pipe(
    $I.annotate("EraseStatus", { description: "The active erase operation and its request fingerprint" })
  )
) {}
export declare namespace EraseStatus {
  /**
   * The response with the identifiers a caller can use to resume an active erase.
   *
   * @see {@link EraseStatus} for the schema that checks fields such as `operation` and `request`
   * @category models
   */
  export interface Encoded {
    readonly operation?: string
    readonly request?: string
    readonly revision?: string
  }
}

const errors = [HttpApiError.Unauthorized, HttpApiError.Conflict, HttpApiError.InternalServerError] as const
/**
 * Every erase endpoint requires the dedicated erase credential.
 *
 * @category constants
 */
export const eraseGroup = HttpApiGroup.make("erase").add(
  HttpApiEndpoint.get("status", "/erase", { success: EraseStatus, error: errors }),
  HttpApiEndpoint.post("start", "/erase", { payload: EraseBatch, error: errors }),
  HttpApiEndpoint.post("apply", "/erase/:operation/apply", {
    params: { operation: Sha256 },
    success: S.Boolean,
    error: errors
  }),
  HttpApiEndpoint.post("finish", "/erase/:operation/finish", {
    params: { operation: Sha256 },
    query: { generation: S.String.check(S.isUUID(4)) },
    error: errors
  })
)
