/**
 * Credential that signed a ruling.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Credential that signed a ruling.
 *
 * @see {@link KeyId.Encoded} for the signing key identifier string.
 * @category models
 */
export const KeyId = S.NonEmptyString.pipe(
  S.brand("KeyId"),
  $I.annotate("KeyId", { description: "Credential that signed a ruling." })
)
export type KeyId = typeof KeyId.Type
export declare namespace KeyId {
  /**
   * The encoded form of KeyId.
   *
   * @see {@link KeyId} for rejecting an empty key identifier.
   * @category models
   */
  export type Encoded = string
}
