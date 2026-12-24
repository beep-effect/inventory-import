/**
 * The values every block of the item shares: the key a SKU is compared by, the id of the instance it names in one
 * organization, the item's whole record as one text, and the version, which is the id of the change that made the
 * record and never a counter. Each is a bounded text or a whole number, because the prover reads a bound and tries
 * only values a real command can carry. An edit reads the stored record through ItemFields and replaces only the values
 * a person can edit. The one thing not to break: a version is compared for equality only, so nothing here may give
 * it an order.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Version } from "@inventory/catalog-contract/Item/ItemQuery.payload"

import { $I } from "../internal/identity.ts"
import { ImportKey } from "../values/ImportKey.id.ts"

/**
 * The id of the change that made an item's record what it is; never a counter
 *
 * @category models
 */
export { Version }

/**
 * The key a SKU is compared by: the SKU with no spaces, in upper case
 *
 * **Details**
 *
 * The key a SKU is compared by, as the item's commands take it: the text the contract's `skuKey` gives (no spaces,
 * upper case), bounded and not matched against the SKU's pattern, for the reason `ImportKey` gives.
 *
 * @see {@link SkuKey.Encoded} for the sku key supplied as a string
 * @category models
 */
export const SkuKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("SkuKey", {
    description: "The key a SKU is compared by: the SKU with no spaces, in upper case"
  })
)
export type SkuKey = typeof SkuKey.Type
export declare namespace SkuKey {
  /**
   * The `SkuKey` shape as it is encoded.
   *
   * @see {@link SkuKey} for the schema that checks the sku key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The text of an organization's id: one to 64 characters
 *
 * **Details**
 *
 * An organization's id as the item's commands take it: the text of the kernel's `OrganizationId`, never empty, so the
 * instance a command names is always one organization's.
 *
 * @see {@link OrganizationKey.Encoded} for the organization key supplied as a string
 * @category models
 */
export const OrganizationKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("OrganizationKey", {
    description: "The text of an organization's id: one to 64 characters"
  })
)
export type OrganizationKey = typeof OrganizationKey.Type
export declare namespace OrganizationKey {
  /**
   * The `OrganizationKey` shape as it is encoded.
   *
   * @see {@link OrganizationKey} for the schema that checks the organization key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The id of the instance that is one organization's item under one SKU key: the two, with a `/` between.
 *
 * **Details**
 *
 * "One item per SKU" holds because the SKU's key is the instance: two commands that name the same organization and
 * the same key reach the same item, and are decided one after the other.
 *
 * @category converting
 */
export const itemKeyOf = (item: { readonly organizationId: string; readonly sku: string }): string =>
  `${item.organizationId}/${item.sku}`

/**
 * An item's whole record, as one text
 *
 * **Details**
 *
 * An item's whole record as the one text an encoder writes for it: its SKU, name, category, unit, cost as digits,
 * stock numbers, switches, tags, dates, dimensions and vendors. Bounded as a row's decision is (`Flags`): what one
 * row's fifteen fields may hold.
 *
 * **Gotchas**
 *
 * This bound alone is not an edit schema. EditItem reads the editable values through ItemValues and the stored
 * record through ItemFields. The prover treats the merge as pure; its property test checks the fields.
 *
 * @see {@link Fields.Encoded} for the fields supplied as a string
 * @category models
 */
export const Fields = S.String.check(S.isMaxLength(600_000)).pipe(
  $I.annotate("Fields", {
    description: "An item's whole record, as one text"
  })
)
export type Fields = typeof Fields.Type
export declare namespace Fields {
  /**
   * The `Fields` shape as it is encoded.
   *
   * @see {@link Fields} for the schema that checks the fields supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Where on the floor an item is kept; empty when no edit gave it a place
 *
 * **Details**
 *
 * The aisle label as the item's blocks hold it: the text an edit gives, at most 64 characters, and the empty text
 * while no edit gave one. The seed keeps an existing label. An import starts it empty, and a replace and a restore
 * leave it as it is. It is kept beside the record and never inside it, so an import's row, which holds no aisle
 * label, never clears one.
 *
 * **Gotchas**
 *
 * The edit command trims the label before applying this bound.
 *
 * @see {@link Aisle.Encoded} for the aisle supplied as a string
 * @category models
 */
export const Aisle = S.String.check(S.isMaxLength(64)).pipe(
  $I.annotate("Aisle", {
    description: "Where on the floor an item is kept; empty when no edit gave it a place"
  })
)
export type Aisle = typeof Aisle.Type
export declare namespace Aisle {
  /**
   * The `Aisle` shape as it is encoded.
   *
   * @see {@link Aisle} for the schema that checks the aisle supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The aisle label as an item's state and its stored row both hold it: an optional key on the wire (decision 35), read
 * as empty on an item stored before an edit could give one, and empty on an item made without one.
 *
 * @category models
 */
export const heldAisle = () => ({
  aisle: Aisle.pipe(
    S.annotateKey({ description: "Where on the floor it is kept, as seeded or edited; empty for none" }),
    S.withConstructorDefault(Effect.succeed("")),
    S.withDecodingDefaultTypeKey(Effect.succeed(""))
  )
})

/**
 * One confirm of an import, as its sender names it
 *
 * **Details**
 *
 * One confirm of an import, as its sender names it: what a take-back names. Bounded, and compared only.
 *
 * @see {@link ConfirmKey.Encoded} for the confirm key supplied as a string
 * @category models
 */
export const ConfirmKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("ConfirmKey", {
    description: "One confirm of an import, as its sender names it"
  })
)
export type ConfirmKey = typeof ConfirmKey.Type
export declare namespace ConfirmKey {
  /**
   * The `ConfirmKey` shape as it is encoded.
   *
   * @see {@link ConfirmKey} for the schema that checks the confirm key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The number of the file's row an item came from
 *
 * **Details**
 *
 *
 *
 * @see {@link SourceRow.Encoded} for the source row supplied as a number
 * @category models
 */
export const SourceRow = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("SourceRow", {
    description: "The number of the file's row an item came from"
  })
)
export type SourceRow = typeof SourceRow.Type
export declare namespace SourceRow {
  /**
   * The `SourceRow` shape as it is encoded.
   *
   * @see {@link SourceRow} for the schema that checks the source row supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Which item of its row this is; 0 when the row holds one
 *
 * **Details**
 *
 * Which item of its row an item is, when the row holds several: 0 for a row that holds one.
 *
 * @see {@link SourcePart.Encoded} for the source part supplied as a number
 * @category models
 */
export const SourcePart = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("SourcePart", {
    description: "Which item of its row this is; 0 when the row holds one"
  })
)
export type SourcePart = typeof SourcePart.Type
export declare namespace SourcePart {
  /**
   * The `SourcePart` shape as it is encoded.
   *
   * @see {@link SourcePart} for the schema that checks the source part supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * What an item's create wrote of it and the table keeps: who confirmed it, where in which import's file it came from,
 * and its record. The create's event and the stored row both carry these fields, each described alike.
 *
 * @category models
 */
export const createdFields = () => ({
  createdBy: S.String.pipe(S.annotateKey({ description: "The member whose confirm created it" })),
  importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm created it" })),
  confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its sender names it" })),
  row: SourceRow.pipe(S.annotateKey({ description: "The number of the file's row it came from" })),
  part: SourcePart.pipe(S.annotateKey({ description: "Which item of that row it is; 0 when the row holds one" })),
  fields: Fields.pipe(S.annotateKey({ description: "Its whole record, as one text" }))
})
