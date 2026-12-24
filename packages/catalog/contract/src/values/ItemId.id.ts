/**
 * A stored item's id. Branded, so no other id can stand in for it, and checked, so a malformed one is refused as a
 * 400 naming it, before any lookup.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { Uuid } from "./Uuid.value.ts"

/**
 * A stored item's id, given when an import created it
 *
 * **Details**
 *
 * A stored item.
 *
 * @see {@link ItemId.Encoded} for the item id supplied as a string
 * @category models
 */
export const ItemId = Uuid.pipe(
  S.brand("ItemId"),
  $I.annotate("ItemId", { description: "A stored item's id, given when an import created it" })
)
export type ItemId = typeof ItemId.Type
export declare namespace ItemId {
  /**
   * The item ID encoded as UUID text.
   *
   * @see {@link ItemId} for the schema that checks the item id supplied as a string
   * @category models
   */
  export type Encoded = string
}
