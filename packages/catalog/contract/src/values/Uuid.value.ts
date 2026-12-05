/**
 * The text the uuid ids of the catalog are made from: an import's, an item's, a confirm's and a suggestion's.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A version 4 UUID as text, checked: the base each uuid id brands, so a request cannot send an id no row could have.
 *
 * **Details**
 *
 * Every id the catalog makes is `SecureRandom.uuidV4`, so another version, the nil UUID and the max UUID are refused.
 *
 * @category models
 */
export const Uuid = S.String.check(S.isUUID(4)).pipe(
  $I.annotate("Uuid", {
    description:
      "A version 4 UUID as text, checked: the base each uuid id brands, so a request cannot send an id no row could have."
  })
)
/** The decoded value of `Uuid`: a version 4 UUID as text. */
export type Uuid = typeof Uuid.Type
export declare namespace Uuid {
  /**
   * The encoded value of `Uuid`, written out.
   *
   * @category models
   */
  export type Encoded = string
}
