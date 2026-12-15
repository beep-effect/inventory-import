/**
 * An item as stored for one organization, and the item itself without what storing it added. The one thing not to
 * break: `revision` is 1 as the import created it, one more after each change. The aisle label and shelf code live
 * here because only an edit sets them. An import never reads, compares or clears them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { nullAsNone } from "@beep/schema/Wire"

import { aboutClass, noTerm } from "@inventory/kernel/TermsPointer"
import { Instant } from "@inventory/kernel/Text"

import { personName } from "../../internal/described.ts"
import { $I } from "../../internal/identity.ts"
import { ItemId } from "../../values/ItemId.id.ts"
import { AisleLabel } from "./AisleLabel.value.ts"
import { ItemFields } from "./ItemFields.value.ts"
import { ShelfCode } from "./ShelfCode.value.ts"

/**
 * An item as stored for one organization
 *
 * @category models
 */
export class StoredItem extends S.Opaque<StoredItem, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ItemId.annotateKey({ description: "The item's id, given when the import created it" }).pipe(
      S.annotateKey(aboutClass("inv:InventoryItemSpecification"))
    ),
    ...ItemFields.fields,
    aisleLabel: AisleLabel.pipe(
      nullAsNone({ description: "Where on the floor the item is kept; null until an edit gives it one" }),
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey(noTerm("Deferred", "warehouse"))
    ),
    shelfCode: ShelfCode.pipe(
      nullAsNone({ description: "The shelf identifier; null when unset" }),
      S.withDecodingDefaultTypeKey(Effect.succeedNone),
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey(noTerm("Deferred", "warehouse"))
    ),
    createdAt: Instant.pipe(
      S.annotateKey({ description: "When the import created the item" }),
      S.annotateKey(noTerm("Bookkeeping"))
    ),
    createdBy: personName("Who confirmed the import that created the item").pipe(S.annotateKey(noTerm("Bookkeeping"))),
    revision: S.Int.check(S.isGreaterThanOrEqualTo(1))
      .annotateKey({
        description:
          "1 as the import created it, one more after each change. An edit names the revision it was made on, and a " +
          "take-back of the import removes only items still at 1",
        examples: [1]
      })
      .pipe(S.annotateKey(noTerm("Bookkeeping")))
  }).pipe(
    $I.annotate("StoredItem", {
      ...aboutClass("inv:InventoryItemSpecification"),
      storedForm: true,
      description: "An item as stored for one organization"
    })
  )
) {
  /** The item's fields without its id, location details, creation metadata, or revision: what an import writes. */
  static readonly fieldsOf = (item: StoredItem): ItemFields => {
    const {
      id: _id,
      aisleLabel: _aisle,
      shelfCode: _shelf,
      createdAt: _at,
      createdBy: _by,
      revision: _revision,
      ...fields
    } = item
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
    readonly aisleLabel: string | null
    readonly shelfCode?: string | null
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
