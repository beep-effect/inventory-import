/**
 * THE INVENTORY ITEM. What the import brings in and the Items page lists: a SKU (the key a second import is matched
 * by), a name, a category and a unit of measure from fixed lists, a unit cost in US dollars, stock numbers, two
 * switches, tags, two dates, and two nested values (dimensions and up to three vendors). The one thing not to break:
 * every value is read from the text as written (a cost from its digits as a decimal string, never through a float; a
 * date only when it has one reading), never through a guess.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Instant } from "@inventory/kernel/Text"
import { nullAsNone } from "@inventory/kernel/Wire"

import { personName } from "../internal/Described.ts"
import { Category } from "../values/Category.value.ts"
import { ItemId } from "../values/ItemId.id.ts"
import { Count } from "./values/Count.value.ts"
import { Dimensions } from "./values/Dimensions.value.ts"
import { IsoDate } from "./values/IsoDate.value.ts"
import { Stocking } from "./values/Stocking.value.ts"
import { UnitCost } from "./values/UnitCost.value.ts"
import { Uom } from "./values/Uom.value.ts"
import { Vendor } from "./values/Vendor.value.ts"

/** The SKU's form: three capital letters, a hyphen, four digits. */
export const skuPattern = /^[A-Z]{3}-[0-9]{4}$/

/** The longest description an item may be given by an edit, in characters. */
export const maxDescriptionLength = 32_767

/** The longest name an item may have, after trimming. */
export const maxNameLength = 120

/**
 * What one item needs before it can be stored. A row of the file becomes this only when every value was read without
 * a doubt; the server decodes each row through it again before writing.
 */
export class ItemFields extends S.Opaque<ItemFields, { readonly brand: unique symbol }>()(
  S.Struct({
    sku: S.String.check(S.isPattern(skuPattern))
      .annotate({
        description: "The item's SKU, unique in its organization: three capitals, a hyphen, four digits",
        examples: ["SHH-9574"]
      })
      .annotateKey({
        description: "The code the item is known by. No two items of one organization share it, and it never changes",
        messageMissingKey: "Give the item's SKU: three capital letters, a hyphen and four digits, like SHH-9574."
      }),
    name: S.NonEmptyString.check(
      S.isMaxLength(maxNameLength),
      // A name of only spaces is no name.
      S.isPattern(/\S/, { expected: "a name with at least one character that is not a space" })
    ).annotateKey({
      description: "The item's name, 1 to 120 characters, trimmed",
      examples: ["Oak Foam Insert"]
    }),
    description: S.String.annotate({
      description: "Free text; null for none",
      examples: ["Oak foam insert for general use."]
    }).pipe(nullAsNone({ description: "What the item is, in a sentence or two; null when the file gives none" })),
    category: Category.annotateKey({
      description:
        "What kind of stock the item is: one of raw-materials, components, finished-goods, packaging, supplies",
      messageMissingKey: "Choose the category."
    }),
    uom: Uom.annotateKey({
      description: "The unit the item is counted and costed in: EA (each), BX (box), KG, M or L",
      messageMissingKey: "Choose the unit of measure."
    }),
    unitCost: UnitCost.annotateKey({
      description: "The cost of one unit in US dollars, a decimal string read from the digits, up to 4 decimals"
    }),
    quantityOnHand: Count.annotateKey({
      description: "How many are in stock; 0 when the file gives none",
      examples: [3845]
    }),
    reorderPoint: Count.annotate({ description: "The stock level to reorder at; null for none", examples: [402] }).pipe(
      nullAsNone({ description: "Reorder when the quantity on hand falls to this number; null when nobody set one" })
    ),
    // Whether the item is in use; active when the file does not say.
    stocking: Stocking,
    lotTracked: S.Boolean.annotateKey({
      description: "Whether stock is tracked by lot; false when the file does not say"
    }),
    tags: S.Array(S.String)
      .annotate({ description: "Lower-case tags, each once", examples: [["fragile"]] })
      .annotateKey({ description: "Words the item is filed under; the file writes them in one cell with | between" }),
    firstReceivedOn: IsoDate.annotate({
      description: "ISO date first received; null for none",
      examples: ["2019-03-18"]
    }).pipe(
      nullAsNone({ description: "The day the item first came into stock, as year-month-day; null when not known" })
    ),
    dimensions: Dimensions.pipe(
      nullAsNone({ description: "The item's length, width and height with their unit, all together; null for none" })
    ),
    vendors: S.Array(Vendor).check(S.isMaxLength(3)).annotate({ description: "Up to three vendors" }).annotateKey({
      description: "Who the item can be bought from: up to three, at most one of them preferred; empty for none"
    })
  }).annotate({ identifier: "ItemFields", description: "What one item needs before it can be stored" })
) {}
/** `ItemFields` on the wire. */
export declare namespace ItemFields {
  export interface Encoded {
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
    readonly tags: ReadonlyArray<string>
    readonly firstReceivedOn: string | null
    readonly dimensions: Dimensions.Encoded | null
    readonly vendors: ReadonlyArray<Vendor.Encoded>
  }
}

/** An item as stored for one organization. */
export class StoredItem extends S.Opaque<StoredItem, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ItemId.annotateKey({ description: "The item's id, given when the import created it" }),
    ...ItemFields.fields,
    createdAt: Instant.pipe(S.annotateKey({ description: "When the import created the item" })),
    createdBy: personName("Who confirmed the import that created the item"),
    revision: S.Int.annotateKey({
      description:
        "1 as the import created it, one more after each change. An edit names the revision it was made on, and a " +
        "take-back of the import removes only items still at 1",
      examples: [1]
    })
  }).annotate({ identifier: "StoredItem", description: "An item as stored for one organization" })
) {}
/** `StoredItem` on the wire. */
export declare namespace StoredItem {
  export interface Encoded {
    readonly id: string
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
    readonly tags: ReadonlyArray<string>
    readonly firstReceivedOn: string | null
    readonly dimensions: Dimensions.Encoded | null
    readonly vendors: ReadonlyArray<Vendor.Encoded>
    readonly createdAt: string
    readonly createdBy: string
    readonly revision: number
  }
}

/** The item itself, without what storing it added (id, who, when, revision): what a file's row is compared with. */
export const fieldsOf = (item: StoredItem): ItemFields => {
  const { id: _id, createdAt: _at, createdBy: _by, revision: _revision, ...fields } = item
  return ItemFields.make(fields, { disableChecks: true })
}

/**
 * What a person sends to change one item by hand: the plain values it should have afterwards, and the revision they
 * saw. The SKU is not among them (it is the item's identity), nor are tags, dimensions and vendors, which only an
 * import writes. An edit made on an older revision is refused instead of overwriting a change the person did not see.
 * What an item cannot be is refused by this schema, as a 400 that names the field: a name of only spaces, a day that
 * is not on the calendar, and (through `Stocking`) discontinued and active at once.
 */
export class ItemEdit extends S.Opaque<ItemEdit, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int.check(S.isGreaterThanOrEqualTo(1)).annotateKey({
      description: "The revision the person was looking at when they made the change",
      examples: [1],
      messageMissingKey: "Send the revision of the item the change was made on."
    }),
    name: ItemFields.fields.name.annotateKey({ messageMissingKey: "Give the item a name." }),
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
    })
  }).annotate({
    identifier: "ItemEdit",
    description: "The plain values one item should have after an edit, and the revision it was made on"
  })
) {}
/** `ItemEdit` on the wire. */
export declare namespace ItemEdit {
  export interface Encoded {
    readonly revision: number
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
  }
}
