/**
 * The key a browser gives an upload. Branded, so no other id can stand in for it, and bounded, so a request cannot
 * send a key no row could have.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Chosen by the browser for one file: a begin sent again with the same key is the same upload
 *
 * **Details**
 *
 * The key a browser chooses for one file, so a begin sent twice is one upload.
 *
 * @see {@link UploadKey.Encoded} for the upload key supplied as a string
 * @category models
 */
export const UploadKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  S.brand("UploadKey"),
  $I.annotate("UploadKey", {
    description: "Chosen by the browser for one file: a begin sent again with the same key is the same upload"
  })
)
export type UploadKey = typeof UploadKey.Type
export declare namespace UploadKey {
  /**
   * The encoded value of `UploadKey`, written out.
   *
   * @see {@link UploadKey} for the schema that checks the upload key supplied as a string
   * @category models
   */
  export type Encoded = string
}
