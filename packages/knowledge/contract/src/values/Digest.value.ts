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
 * @category models
 */
export const Digest = S.String.check(S.isPattern(/^[a-f0-9]{64}$/))
  .pipe(S.brand("Digest"))
  .pipe($I.annotate("Digest", { description: "Lowercase hexadecimal SHA-256 digest." }))
export type Digest = typeof Digest.Type
export declare namespace Digest {
  /**
   * The encoded form of Digest.
   *
   * @category models
   */
  export type Encoded = string
}
