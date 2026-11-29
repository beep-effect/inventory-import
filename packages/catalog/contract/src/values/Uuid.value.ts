/**
 * The text the uuid ids of the catalog are made from: an import's, an item's, a confirm's and a suggestion's.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** A UUID as text, checked: the base each uuid id brands, so a request cannot send an id no row could have. */
export const Uuid = S.String.check(S.isUUID())
/** The decoded value of `Uuid`: a UUID as text. */
export type Uuid = typeof Uuid.Type
/** The encoded value of `Uuid`, written out. */
export declare namespace Uuid {
  export type Encoded = string
}
