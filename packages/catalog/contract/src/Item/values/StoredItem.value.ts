/**
 * An item as stored for one organization, and the item itself without what storing it added. The one thing not to
 * break: `revision` is 1 as the import created it, one more after each change.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Instant } from "@inventory/kernel/Text"

import { personName } from "../../internal/described.ts"
import { $I } from "../../internal/identity.ts"
import { ItemId } from "../../values/ItemId.id.ts"
import { ItemFields } from "./ItemFields.value.ts"

/**
 * An item as stored for one organization
 *
 * @category models
 */
export class StoredItem extends S.Opaque<StoredItem, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ItemId.annotateKey({ description: "The item's id, given when the import created it" }),
    ...ItemFields.fields,
    createdAt: Instant.pipe(S.annotateKey({ description: "When the import created the item" })),
    createdBy: personName("Who confirmed the import that created the item"),
    revision: S.Int.check(S.isGreaterThanOrEqualTo(1)).annotateKey({
      description:
        "1 as the import created it, one more after each change. An edit names the revision it was made on, and a " +
        "take-back of the import removes only items still at 1",
      examples: [1]
    })
  }).pipe($I.annotate("StoredItem", { description: "An item as stored for one organization" }))
) {
  /** The item's fields without its id, creation metadata, or revision. */
  static readonly fieldsOf = (item: StoredItem): ItemFields => {
    const { id: _id, createdAt: _at, createdBy: _by, revision: _revision, ...fields } = item
    // Checked again: a stored item's fields are `ItemFields`' own, so nothing the item held is refused here.
    return ItemFields.make(fields)
  }

  static readonly encodeEffect = S.encodeEffect(this)

  /** A list of stored items. */
  static readonly Collection = this.pipe(
    S.Array,
    withStatics((items) => ({ encodeEffect: S.encodeEffect(items) }))
  )
}
export declare namespace StoredItem {
  /**
   * `StoredItem` on the wire.
   *
   * @category models
   */
  export interface Encoded extends ItemFields.Encoded {
    readonly id: string
    readonly createdAt: string
    readonly createdBy: string
    readonly revision: number
  }
}

/**
 * The item itself, without what storing it added (id, who, when, revision): what a file's row is compared with.
 *
 * @category getters
 */
export const fieldsOf = StoredItem.fieldsOf
