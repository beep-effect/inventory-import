/**
 * A stored item's id. Branded, so no other id can stand in for it, and checked, so a malformed one is refused as a
 * 400 naming it, before any lookup.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Uuid } from "./Uuid.value.ts"

/** A stored item. */
export const ItemId = Uuid.pipe(
  S.brand("ItemId"),
  S.annotate({ identifier: "ItemId", description: "A stored item's id, given when an import created it" })
)
/** The decoded value of `ItemId`. */
export type ItemId = typeof ItemId.Type
