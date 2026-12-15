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
 * @category models
 */
export const KeyId = S.NonEmptyString.pipe(S.brand("KeyId")).pipe(
  $I.annotate("KeyId", { description: "Credential that signed a ruling." })
)
export type KeyId = typeof KeyId.Type
export declare namespace KeyId {
  /**
   * The encoded form of KeyId.
   *
   * @category models
   */
  export type Encoded = string
}
