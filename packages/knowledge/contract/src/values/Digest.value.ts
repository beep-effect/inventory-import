/**
 * Lowercase hexadecimal SHA-256 digest.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Lowercase hexadecimal SHA-256 digest.
 *
 * @see {@link Digest.Encoded} for the digest string.
 * @category models
 */
export const Digest = S.String.check(S.isPattern(/^[a-f0-9]{64}$/)).pipe(
  S.brand("Digest"),
  $I.annotate("Digest", { description: "Lowercase hexadecimal SHA-256 digest." })
)
export type Digest = typeof Digest.Type
export declare namespace Digest {
  /**
   * The encoded form of Digest.
   *
   * @see {@link Digest} for checking for 64 lowercase hexadecimal digits.
   * @category models
   */
  export type Encoded = string
}
