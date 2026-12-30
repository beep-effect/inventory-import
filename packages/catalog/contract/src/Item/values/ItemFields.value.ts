/**
 * What one item needs before it can be stored, with the SKU's form and the longest name it may have. The one thing
 * not to break: a row of the file becomes this only when every value was read without a doubt.
 *
 * **Details**
 *
 * decision: 2026-12-01-item-name-preferred-vendor-and-tags-enforced-on-writes
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { nullAsNone } from "@beep/schema/Wire"

import { aboutClass, aboutPath, aboutProperty } from "@inventory/kernel/TermsPointer"

import { $I } from "../../internal/identity.ts"
import { Category } from "../../values/Category.value.ts"
import { Count } from "./Count.value.ts"
import { Dimensions } from "./Dimensions.value.ts"
import { IsoDate } from "./IsoDate.value.ts"
import { Stocking } from "./Stocking.value.ts"
import { UnitCost } from "./UnitCost.value.ts"
import { Uom } from "./Uom.value.ts"
import { Vendor } from "./Vendor.value.ts"

/**
 * The SKU's form: three capital letters, a hyphen, four digits.
 *
 * @category constants
 */
export const skuPattern = /^[A-Z]{3}-[0-9]{4}$/

/**
 * The longest name an item may have, after trimming.
 *
 * @category constants
 */
export const maxNameLength = 120

/**
 * One tag as an item keeps it: lower case (unchanged by `toLowerCase`, so `café` and `m8` are tags), never empty. Drawn
 * values are plain lower-case words, since a drawn capital outside A to Z would only be thrown away.
 */
const Tag = S.String.check(
  S.isMinLength(1),
  S.isLowercased({
    expected: "a tag in lower case",
    arbitraryConstraint: { patterns: [{ source: "^[a-z0-9]+(?:[ -][a-z0-9]+)*$", flags: "" }] }
  })
)

// One tag as it is stored or sent: read trimmed and in lower case; written as it is.
const TagAsStored = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.trim()),
  S.decodeTo(S.String, SchemaTransformation.toLowerCase())
)

/**
 * Decodes tags in canonical form, dropping empty and repeated values. Previously stored tags are normalized
 * in memory when read.
 */
const eachTagOnce = SchemaTransformation.transform({
  decode: (tags: ReadonlyArray<string>): ReadonlyArray<string> => A.dedupe(A.filter(tags, Str.isNonEmpty)),
  encode: identity
})

/**
 * Rejects multiple preferred vendors on write. Existing items remain readable.
 *
 * @category predicates
 */
export const onePreferredAtMost = S.makeFilter(
  (item: { readonly vendors: ReadonlyArray<Vendor> }) =>
    A.length(A.filter(item.vendors, (vendor) => vendor.isPreferred)) <= 1,
  {
    title: "One preferred vendor at most",
    description: "No more than one of an item's vendors is preferred.",
    expected: "at most one preferred vendor"
  }
)

const ReorderAtCount = Count.pipe(
  $I.annotate("ReorderAtCount", { description: "The stock level to reorder at; null for none", examples: [402] })
)

/**
 * What one item needs before it can be stored
 *
 * **Details**
 *
 * What one item needs before it can be stored. A row of the file becomes this only when every value was read without
 * a doubt; the server decodes each row through it again before writing.
 *
 * @see {@link ItemFields.Encoded} for fields such as `sku` and `name`
 * @category models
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
      })
      .pipe(
        S.annotateKey(
          aboutPath([
            {
              property: "inv:identifiedBy",
              node: "inv:ItemIdentifier",
              fixed: [{ property: "inv:identifierKind", concept: "inv:IdentifierKindScheme-sku" }]
            },
            { property: "inv:identifierText" }
          ])
        )
      ),
    name: S.NonEmptyString.check(
      S.isMaxLength(maxNameLength),
      // A name of only spaces is no name.
      S.isPattern(/\S/, { expected: "a name with at least one character that is not a space" })
    )
      .annotateKey({
        description: "The item's name, 1 to 120 characters, trimmed",
        examples: ["Oak Foam Insert"]
      })
      .pipe(S.annotateKey(aboutProperty("inv:name"))),
    description: S.String.annotate({
      description: "Free text; null for none",
      examples: ["Oak foam insert for general use."]
    }).pipe(
      nullAsNone({ description: "What the item is, in a sentence or two; null when the file gives none" }),
      S.annotateKey(aboutProperty("inv:description"))
    ),
    category: Category.annotateKey({
      description:
        "What kind of stock the item is: one of raw-materials, components, finished-goods, packaging, supplies",
      messageMissingKey: "Choose the category."
    }).pipe(S.annotateKey(aboutProperty("inv:itemCategory"))),
    uom: Uom.annotateKey({
      description: "The unit the item is counted and costed in: EA (each), BX (box), KG, M or L",
      messageMissingKey: "Choose the unit of measure."
    }).pipe(S.annotateKey(aboutProperty("inv:baseUnit"))),
    unitCost: UnitCost.annotateKey({
      description: "The cost of one unit in US dollars, a decimal string read from the digits, up to 4 decimals"
    }).pipe(
      S.annotateKey(
        aboutPath([
          { property: "inv:costOf", node: "inv:CostObservation", reverse: true },
          { property: "inv:costAmount", node: "inv:MoneyAmount" },
          { property: "inv:minorUnits" }
        ])
      )
    ),
    quantityOnHand: Count.annotateKey({
      description: "How many are in stock; 0 when the file gives none",
      examples: [3845]
    }).pipe(
      S.annotateKey(
        aboutPath([
          { property: "inv:forItem", node: "inv:StockPosition", reverse: true },
          { property: "inv:hasMeasure", node: "inv:InventoryMeasure" },
          { property: "inv:hasQuantity", node: "inv:QuantityValue" },
          { property: "inv:numericValue" }
        ])
      )
    ),
    reorderPoint: ReorderAtCount.pipe(
      nullAsNone({ description: "Reorder when the quantity on hand falls to this number; null when nobody set one" }),
      S.annotateKey(
        aboutPath([{ property: "inv:reorderPoint", node: "inv:QuantityValue" }, { property: "inv:numericValue" }])
      )
    ),
    // Whether the item is in use; active when the file does not say.
    stocking: Stocking.pipe(S.annotateKey(aboutProperty("inv:lifecycleState"))),
    lotTracked: S.Boolean.annotateKey({
      description: "Whether stock is tracked by lot; false when the file does not say"
    }).pipe(S.annotateKey(aboutProperty("inv:trackingMethod"))),
    // Checked on what code holds, so a write of other tags is refused; read through `eachTagOnce`.
    tags: S.Array(TagAsStored)
      .pipe(
        S.decodeTo(
          S.Array(Tag)
            .check(S.isUnique())
            .annotate({ description: "Lower-case tags, each once", examples: [["fragile"]] }),
          eachTagOnce
        )
      )
      .annotateKey({ description: "Words the item is filed under; the file writes them in one cell with | between" })
      .pipe(S.annotateKey(aboutProperty("inv:taggedWith"))),
    firstReceivedOn: IsoDate.pipe(
      nullAsNone({ description: "The day the item first came into stock, as year-month-day; null when not known" }),
      S.flip,
      S.annotateKey({ examples: ["2019-03-18"] }),
      S.flip,
      S.annotateKey(aboutProperty("inv:firstReceivedOn"))
    ),
    dimensions: Dimensions.pipe(
      nullAsNone({ description: "The item's length, width and height with their unit, all together; null for none" }),
      S.annotateKey(
        aboutPath([{ property: "inv:length", node: "inv:QuantityValue" }, { property: "inv:numericValue" }])
      )
    ),
    vendors: S.Array(Vendor)
      .check(S.isMaxLength(3))
      .annotate({ description: "Up to three vendors" })
      .annotateKey({
        description: "Who the item can be bought from: up to three, at most one of them preferred; empty for none"
      })
      .pipe(
        S.annotateKey(
          aboutPath([
            { property: "inv:offeredItem", node: "inv:VendorItem", reverse: true },
            { property: "inv:vendorName" }
          ])
        )
      )
  }).pipe(
    $I.annotate("ItemFields", {
      ...aboutClass("inv:InventoryItemSpecification"),
      fieldsOnly: true,
      description: "What one item needs before it can be stored"
    })
  )
) {
  /** An item as it is written: its fields, with at most one preferred vendor. Encoding refuses any other. */
  static readonly toWrite = ItemFields.check(onePreferredAtMost)

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /** The item's fields as JSON text. */
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      decodeOption: S.decodeOption(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
  /** The item's fields as JSON text, for a caller that measures it; none for fields that cannot be written so. */
  static readonly encodeJsonOption = S.encodeOption(this.FromJson)

  /** The item's fields as written to storage, with at most one preferred vendor. */
  static readonly WriteFromJson = S.fromJsonString(this.toWrite).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema), encodeOption: S.encodeOption(schema) }))
  )

  static readonly isSku = S.is(this.fields.sku)
  static readonly isName = S.is(this.fields.name)
}
export declare namespace ItemFields {
  /**
   * `ItemFields` on the wire.
   *
   * @see {@link ItemFields} for the schema that checks fields such as `sku` and `name`
   * @category models
   */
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
