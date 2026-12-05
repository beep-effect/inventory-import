/**
 * What one item needs before it can be stored, with the SKU's form and the longest name it may have. The one thing
 * not to break: a row of the file becomes this only when every value was read without a doubt.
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

import { $I } from "../../internal/identity.ts"
import { Category } from "../../values/Category.value.ts"
import { Count } from "./Count.value.ts"
import { Dimensions } from "./Dimensions.value.ts"
import { IsoDate } from "./IsoDate.value.ts"
import { Stocking } from "./Stocking.value.ts"
import { UnitCost } from "./UnitCost.value.ts"
import { Uom } from "./Uom.value.ts"
import { Vendor } from "./Vendor.value.ts"

/** The SKU's form: three capital letters, a hyphen, four digits. */
export const skuPattern = /^[A-Z]{3}-[0-9]{4}$/

/** The longest name an item may have, after trimming. */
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
 * Tags as an item reads them: trimmed, lower case, each once, the empty ones dropped, the way the import writes them
 * (`canonicalTags`). An item stored before tags were checked reads so, and nothing stored is rewritten (Benjamin,
 * 2026-12-01: "Items already stored keep reading as they are, with tags normalised on read").
 */
const eachTagOnce = SchemaTransformation.transform({
  decode: (tags: ReadonlyArray<string>): ReadonlyArray<string> => A.dedupe(A.filter(tags, Str.isNonEmpty)),
  encode: identity
})

/**
 * At most one vendor of an item is preferred. Checked where an item is written (`toWrite`), not where one is read: an
 * item stored before the check that names two still opens (Benjamin, 2026-12-01: "Enforce on writes").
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
    reorderPoint: ReorderAtCount.pipe(
      nullAsNone({ description: "Reorder when the quantity on hand falls to this number; null when nobody set one" })
    ),
    // Whether the item is in use; active when the file does not say.
    stocking: Stocking,
    lotTracked: S.Boolean.annotateKey({
      description: "Whether stock is tracked by lot; false when the file does not say"
    }),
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
      .annotateKey({ description: "Words the item is filed under; the file writes them in one cell with | between" }),
    firstReceivedOn: IsoDate.pipe(
      nullAsNone({ description: "The day the item first came into stock, as year-month-day; null when not known" }),
      S.flip,
      S.annotateKey({ examples: ["2019-03-18"] }),
      S.flip
    ),
    dimensions: Dimensions.pipe(
      nullAsNone({ description: "The item's length, width and height with their unit, all together; null for none" })
    ),
    vendors: S.Array(Vendor).check(S.isMaxLength(3)).annotate({ description: "Up to three vendors" }).annotateKey({
      description: "Who the item can be bought from: up to three, at most one of them preferred; empty for none"
    })
  }).pipe($I.annotate("ItemFields", { description: "What one item needs before it can be stored" }))
) {
  /** An item as it is written: its fields, with at most one preferred vendor. Encoding refuses any other. */
  static readonly toWrite = ItemFields.check(onePreferredAtMost)

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /** The item's fields as JSON text. */
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )

  /** The item's fields as written to storage, with at most one preferred vendor. */
  static readonly WriteFromJson = S.fromJsonString(this.toWrite).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )

  static readonly isSku = S.is(this.fields.sku)
  static readonly isName = S.is(this.fields.name)
}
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
