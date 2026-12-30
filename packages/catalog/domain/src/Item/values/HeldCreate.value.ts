/**
 * What one import's confirms created that is still stored, read a page at a time by the saga that walks a take-back's
 * items (`TakeBackItems`). The one thing not to break: it is read from what `ItemRows` stored of the items' own
 * events, so an item a confirm planned and did not write (already there, changed since) is not among them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ItemRow } from "./ItemRow.value.ts"

/**
 * One stored item an import's confirm created, without its record
 *
 * **Details**
 *
 * The item is held whoever changed it since. The confirm, the row and the part make the version the create gave it.
 *
 * @see {@link HeldCreate.Encoded} for the `item`, `confirm`, `row` and `part` fields
 * @category models
 */
export class HeldCreate extends S.Opaque<HeldCreate, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemRow.fields.item,
    confirm: ItemRow.fields.confirm,
    row: ItemRow.fields.row,
    part: ItemRow.fields.part
  }).pipe($I.annotate("HeldCreate", { description: "One stored item an import's confirm created, without its record" }))
) {}
export declare namespace HeldCreate {
  /**
   * The `HeldCreate` shape as it is encoded.
   *
   * @see {@link HeldCreate} for the schema that checks the `item`, `confirm`, `row` and `part` fields
   * @category models
   */
  export interface Encoded {
    readonly item: ItemRow.Encoded["item"]
    readonly confirm: ItemRow.Encoded["confirm"]
    readonly row: ItemRow.Encoded["row"]
    readonly part: ItemRow.Encoded["part"]
  }
}
