/**
 * The server signs the exact UTF-8 payload. Pin the public key on preparation and verify before decoding.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

const handle = S.String.check(S.isPattern(/^[0-9a-f]{64}$/))
const handles = {
  account: handle.pipe(S.annotateKey({ description: "The opaque account on this origin" })),
  scope: handle.pipe(S.annotateKey({ description: "The opaque account, organization and membership on this origin" }))
}

/**
 * Prepare or recheck local access
 *
 * @see {@link OfflineRequest.Encoded} for the two accepted POST bodies
 *
 * @category models
 */
export const OfflineRequest = S.TaggedUnion({
  Prepare: {},
  Recheck: handles
}).pipe(
  $I.annotate("OfflineRequest", { description: "Prepare or recheck local access" }),
  withStatics((schema) => ({ encodeJson: S.encodeEffect(S.fromJsonString(schema)) }))
)

export type OfflineRequest = typeof OfflineRequest.Type

export declare namespace OfflineRequest {
  /**
   * The initial request or an account and scope from a prior grant.
   *
   * @see {@link OfflineRequest} for the schema that checks the handles
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Prepare" }
    | { readonly _tag: "Recheck"; readonly account: string; readonly scope: string }
}

const checked = {
  ...handles,
  version: S.Literal(1).pipe(S.annotateKey({ description: "Signed payload version" })),
  origin: S.NonEmptyString.pipe(S.annotateKey({ description: "The site's exact origin" })),
  checkedAt: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "Server time of the check" }))
}

/**
 * A local permission check for one membership
 *
 * **Details**
 *
 * A grant or explicit removal. All wire times are Unix milliseconds. A grant without `feed` offers no inventory feed. One
 * with `noNewFiles` lets the person finish the file they have and start no other, so a grant that says nothing of it lets
 * them start one.
 *
 * @see {@link OfflineClaim.Encoded} for the signed JSON fields
 *
 * @category models
 */
export const OfflineClaim = S.TaggedUnion({
  Granted: {
    ...checked,
    sessionEnds: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "The stored session expiry" })),
    deadline: S.DateTimeUtcFromMillis.pipe(
      S.annotateKey({ description: "Earlier of session expiry and 24 hours after verification" })
    ),
    role: Role.pipe(S.annotateKey({ description: "The current membership role" })),
    feed: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({ description: "Whether the server offers the inventory feed" })
    ),
    noNewFiles: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({ description: "Whether the site has stopped taking new files offline" })
    )
  },
  Removed: checked
}).pipe(
  $I.annotate("OfflineClaim", { description: "A local permission check for one membership" }),
  withStatics((schema) => ({
    encodeJson: S.encodeEffect(S.fromJsonString(schema)),
    decodeJson: S.decodeEffect(S.fromJsonString(schema))
  }))
)

export type OfflineClaim = typeof OfflineClaim.Type

export declare namespace OfflineClaim {
  /**
   * The current membership role and the deadline for using it offline.
   *
   * @category models
   */
  export type Granted = Extract<OfflineClaim, { readonly _tag: "Granted" }>
  /**
   * The grant’s `Encoded` fields include the session expiry and offline deadline in milliseconds.
   *
   * @category models
   */
  export namespace Granted {
    /**
     * A verified membership with both expiry times in milliseconds.
     *
     * @see {@link OfflineClaim} for the signed permission schema
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Granted"
      readonly account: string
      readonly scope: string
      readonly version: 1
      readonly origin: string
      readonly checkedAt: number
      readonly sessionEnds: number
      readonly deadline: number
      readonly role: Role.Encoded
      readonly feed?: boolean
      readonly noNewFiles?: boolean
    }
  }

  /**
   * The server confirmed that the original membership ended.
   *
   * @category models
   */
  export type Removed = Extract<OfflineClaim, { readonly _tag: "Removed" }>
  /**
   * The removal’s `Encoded` fields identify the affected scope and the time of the check.
   *
   * @category models
   */
  export namespace Removed {
    /**
     * A confirmed removal of the original membership.
     *
     * @see {@link OfflineClaim} for the signed removal schema
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Removed"
      readonly account: string
      readonly scope: string
      readonly version: 1
      readonly origin: string
      readonly checkedAt: number
    }
  }

  /**
   * The signed permission or removal with millisecond timestamps.
   *
   * @see {@link OfflineClaim} for the schema that decodes the timestamps
   * @category models
   */
  export type Encoded = Granted.Encoded | Removed.Encoded
}

/**
 * Signed local access response
 *
 * **Details**
 *
 * An Ed25519 signature over the unmodified payload, with the raw public key.
 *
 * @see {@link OfflineAnswer.Encoded} for the base64 wire representation
 *
 * @category models
 */
export class OfflineAnswer extends S.Opaque<OfflineAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    payload: S.NonEmptyString.pipe(S.annotateKey({ description: "The signed OfflineClaim JSON text" })),
    signature: S.Uint8ArrayFromBase64.pipe(S.annotateKey({ description: "Ed25519 signature" })),
    publicKey: S.Uint8ArrayFromBase64.pipe(S.annotateKey({ description: "Raw verification key to pin on preparation" }))
  }).pipe($I.annotate("OfflineAnswer", { description: "Signed local access response" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace OfflineAnswer {
  /**
   * The exact payload string and the base64 signature and key.
   *
   * @see {@link OfflineAnswer} for the schema that decodes both byte arrays
   * @category models
   */
  export interface Encoded {
    readonly payload: string
    readonly signature: string
    readonly publicKey: string
  }
}
