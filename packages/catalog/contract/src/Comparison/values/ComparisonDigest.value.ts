/**
 * The digest that tells whether two copies hold the same items with the same fields.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A digest of an organization's items: its version, a colon and 64 lowercase hexadecimal digits
 *
 * **Details**
 *
 * Two digests are compared as text. The version is part of it, so digests worked out in two ways never agree by
 * accident.
 *
 * @see {@link ComparisonDigest.Encoded} for the digest supplied as a string
 * @category models
 */
export const ComparisonDigest = S.String.check(S.isPattern(/^v1:[0-9a-f]{64}$/)).pipe(
  S.brand("ComparisonDigest"),
  $I.annotate("ComparisonDigest", {
    description: "A digest of an organization's items: its version, a colon and 64 lowercase hexadecimal digits"
  })
)
export type ComparisonDigest = typeof ComparisonDigest.Type
export declare namespace ComparisonDigest {
  /**
   * The digest as plain text.
   *
   * @see {@link ComparisonDigest} for the schema that checks the digest supplied as a string
   * @category models
   */
  export type Encoded = string
}
