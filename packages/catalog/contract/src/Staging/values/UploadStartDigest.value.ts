/**
 * The digest that tells whether two begins under one upload key start the same upload.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A digest of an upload's start: its version, a colon and 64 lowercase hexadecimal digits
 *
 * **Details**
 *
 * Two digests are compared as text. The version is part of it, so digests worked out in two ways never agree by
 * accident.
 *
 * @see {@link UploadStartDigest.Encoded} for the digest supplied as a string
 * @category models
 */
export const UploadStartDigest = S.String.check(S.isPattern(/^v1:[0-9a-f]{64}$/)).pipe(
  S.brand("UploadStartDigest"),
  $I.annotate("UploadStartDigest", {
    description: "A digest of an upload's start: its version, a colon and 64 lowercase hexadecimal digits"
  })
)
export type UploadStartDigest = typeof UploadStartDigest.Type
export declare namespace UploadStartDigest {
  /**
   * The digest as plain text.
   *
   * @see {@link UploadStartDigest} for the schema that checks the digest supplied as a string
   * @category models
   */
  export type Encoded = string
}
