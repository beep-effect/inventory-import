/**
 * What an erase is told of a secret instead of the secret: its hash, its length and a short checksum that says where
 * hashing is worth it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Sha256 } from "@beep/agent-record-model/Common"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The rolling checksum of a secret's bytes, as four lower-case hex digits
 *
 * **Details**
 *
 * It tells an erase which places in the store to hash, about one in 65,536 of those that do not hold the secret. It
 * never decides a match.
 *
 * @see {@link RollingChecksum.Encoded} for the rolling checksum supplied as a string
 * @category models
 */
export const RollingChecksum = S.String.check(
  S.isPattern(/^[0-9a-f]{4}$/, { expected: "a rolling checksum as four lower-case hex digits" })
).pipe(
  S.brand("RollingChecksum"),
  $I.annotate("RollingChecksum", {
    description: "The rolling checksum of a secret's bytes, as four lower-case hex digits"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type RollingChecksum = typeof RollingChecksum.Type
export declare namespace RollingChecksum {
  /**
   * The RollingChecksum representation on the command line.
   *
   * @see {@link RollingChecksum} for the schema that checks the rolling checksum supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A secret known by its hash, its length and its checksum, never by its value
 *
 * **Details**
 *
 * The length is in the captured text's UTF-8 bytes, out of its frame and independent of JavaScript string length. The
 * checksum is absent only when an unfinished erase is resumed, which reads no evidence again.
 *
 * @see {@link Fingerprint.Encoded} for the fields as they are supplied
 * @category models
 */
export class Fingerprint extends S.Opaque<Fingerprint, { readonly brand: unique symbol }>()(
  S.Struct({
    fingerprint: Sha256.pipe(S.annotateKey({ description: "SHA-256 of the secret's UTF-8 bytes" })),
    byteLength: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "How many UTF-8 bytes the secret has" })
    ),
    checksum: RollingChecksum.pipe(
      S.annotateKey({ description: "Rolling checksum of the same bytes, absent when an erase is only resumed" }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("Fingerprint", {
      description: "A secret known by its hash, its length and its checksum, never by its value"
    })
  )
) {}
export declare namespace Fingerprint {
  /**
   * The Fingerprint fields as they are supplied.
   *
   * @see {@link Fingerprint} for the schema that checks them
   * @category models
   */
  export interface Encoded {
    readonly fingerprint: Sha256.Encoded
    readonly byteLength: number
    readonly checksum?: RollingChecksum.Encoded
  }
}
