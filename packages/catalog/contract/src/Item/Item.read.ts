/**
 * THE INVENTORY ITEM. What the import brings in and the Items page lists: a SKU (the key a second import is matched
 * by), a name, a category and a unit of measure from fixed lists, a unit cost in US dollars, stock numbers, two
 * switches, tags, two dates, and two nested values (dimensions and up to three vendors). The one thing not to break:
 * every value is read from the text as written (a cost from its digits as a decimal string, never through a float; a
 * date only when it has one reading), never through a guess.
 *
 * **Details**
 *
 * decision: 2026-12-01-item-name-preferred-vendor-and-tags-enforced-on-writes
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"
import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../internal/identity.ts"
import { Category } from "../values/Category.value.ts"
import { maxAisleLabelLength } from "./values/AisleLabel.value.ts"
import { ItemFields } from "./values/ItemFields.value.ts"
import { maxShelfCodeLength } from "./values/ShelfCode.value.ts"
import { Stocking } from "./values/Stocking.value.ts"
import { Uom } from "./values/Uom.value.ts"

/**
 * The longest description an item may be given by an edit, in characters.
 *
 * @category constants
 */
export const maxDescriptionLength = 32_767

/**
 * The plain values one item should have after an edit, and the revision it was made on
 *
 * **Details**
 *
 * What a person sends to change one item by hand: the plain values it should have afterwards, and the revision they
 * saw. The SKU names the item and is never changed (it is the item's identity), and tags, dimensions and vendors are
 * not among the values, since only an import writes them. The aisle label is the other way round: only an edit writes it, never an import. An edit made on an
 * older revision is refused instead of overwriting a change the person did not see.
 * What an item cannot be is refused by this schema, as a 400 that names the field: a name of only spaces, a day that
 * is not on the calendar, and (through `Stocking`) discontinued and active at once.
 *
 * @category models
 */
export class ItemEdit extends S.Opaque<ItemEdit, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int.check(S.isGreaterThanOrEqualTo(1)).annotateKey({
      description: "The revision the person was looking at when they made the change",
      examples: [1],
      messageMissingKey: "Send the revision of the item the change was made on."
    }),
    sku: ItemFields.fields.sku.annotateKey({
      description: "The SKU of the item the change is of, as the Items page shows it; an edit never changes it",
      messageMissingKey: "Send the SKU of the item the change is of."
    }),
    // Trim before checking the stored name’s length and nonblank constraints.
    name: S.String.pipe(
      S.decodeTo(ItemFields.fields.name.check(S.isTrimmed()), SchemaTransformation.trim())
    ).annotateKey({
      description: "The item's name, 1 to 120 characters; spaces round it are trimmed",
      examples: ["Oak Foam Insert"],
      messageMissingKey: "Give the item a name."
    }),
    description: S.String.check(S.isMaxLength(maxDescriptionLength)).pipe(
      nullAsNone({
        description: "Free text about the item; null for none",
        messageMissingKey: "Give a description, or null for none."
      })
    ),
    category: Category.annotateKey({ messageMissingKey: "Choose the category." }),
    uom: Uom.annotateKey({ messageMissingKey: "Choose the unit of measure." }),
    unitCost: ItemFields.fields.unitCost.annotateKey({ messageMissingKey: "Give the unit cost." }),
    quantityOnHand: ItemFields.fields.quantityOnHand.annotateKey({ messageMissingKey: "Give the quantity on hand." }),
    reorderPoint: ItemFields.fields.reorderPoint.annotateKey({
      messageMissingKey: "Give the reorder point, or null for none."
    }),
    stocking: Stocking.annotateKey({
      description: "Whether the item is in use: active, inactive, or discontinued on a day",
      messageMissingKey: "Say whether the item is active, inactive or discontinued on a day."
    }),
    lotTracked: S.Boolean.annotateKey({
      description: "Whether stock is tracked by lot",
      messageMissingKey: "Say whether the item is lot tracked."
    }),
    firstReceivedOn: ItemFields.fields.firstReceivedOn.annotateKey({
      messageMissingKey: "Give the first received date, or null for none."
    }),
    // Trimmed before its checks, as the name is; the checks are AisleLabel's, on an unnamed schema, so the API
    // document holds the named AisleLabel once.
    aisleLabel: S.String.pipe(
      S.decodeTo(
        S.String.check(S.isMinLength(1), S.isMaxLength(maxAisleLabelLength), S.isTrimmed()),
        SchemaTransformation.trim()
      ),
      nullAsNone({
        description:
          "Where on the floor the item is kept, 1 to 64 characters; spaces round it are trimmed; null for none",
        messageMissingKey: "Give the aisle label, or null for none."
      })
    ),
    // Omitting the key preserves the code. Present null clears it, and present text sets it.
    shelfCode: S.String.pipe(
      S.decodeTo(
        S.String.check(S.isMinLength(1), S.isMaxLength(maxShelfCodeLength), S.isTrimmed()),
        SchemaTransformation.trim()
      ),
      nullAsNone({ description: "Omit the shelf code to keep it, or send null to clear it" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("ItemEdit", {
      description: "The plain values one item should have after an edit, and the revision it was made on"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  static readonly FromJson = this.pipe(
    S.toCodecJson,
    S.fromJsonString,
    withStatics((schema) => ({ encodeOption: S.encodeOption(schema) }))
  )
}
export declare namespace ItemEdit {
  /**
   * `ItemEdit` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly revision: number
    readonly sku: string
    readonly name: string
    readonly description: string | null
    readonly category: Category.Encoded
    readonly uom: Uom.Encoded
    readonly unitCost: string
    readonly quantityOnHand: number
    readonly reorderPoint: number | null
    readonly stocking: Stocking.Encoded
    readonly lotTracked: boolean
    readonly firstReceivedOn: string | null
    readonly aisleLabel: string | null
    readonly shelfCode?: string | null
  }
}
