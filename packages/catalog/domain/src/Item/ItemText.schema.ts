/**
 * The values every block of the item shares: the key a SKU is compared by, the id of the instance it names in one
 * organization, the item's whole record as one text, and the version, which is the id of the change that made the
 * record and never a counter. Each is a bounded text or a whole number, because the prover reads a bound and tries
 * only values a real command can carry. No rule reads inside the record: an item is the same as it was when its text
 * and its version are. The one thing not to break: a version is compared for equality only, so nothing here may give
 * it an order.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { maxShelfCodeLength } from "@inventory/catalog-contract/Item/values/ShelfCode.value"

import { $I } from "../internal/identity.ts"
import { ImportKey } from "../values/ImportKey.id.ts"

/**
 * The key a SKU is compared by: the SKU with no spaces, in upper case
 *
 * **Details**
 *
 * The key a SKU is compared by, as the item's commands take it: the text the contract's `skuKey` gives (no spaces,
 * upper case), bounded and not matched against the SKU's pattern, for the reason `ImportKey` gives.
 *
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
 * The id of the change that made an item's record what it is; never a counter
 *
 * **Details**
 *
 * The id of the change that made an item's record what it is: a text its sender gives, new for every create and
 * every replace.
 *
 * A restore puts back the version the replace found, so the import that made that version can still take its own
 * change back. A counter cannot do that: one that restarts would let a late removal naming 1 meet another import's
 * create.
 *
 * @category models
 */
export const Version = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("Version", {
    description: "The id of the change that made an item's record what it is; never a counter"
  })
)
export type Version = typeof Version.Type
export declare namespace Version {
  /**
   * The `Version` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}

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
 * The field rules (a SKU's form, a cost's digits, a quantity of 0 or more) are not here: with the record held as text
 * the prover does not read them. They stay the contract's schema and the table's checks.
 *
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
 * while no edit gave one. Only an edit writes it: an import's create starts it empty, and a replace and a restore
 * leave it as it is. It is kept beside the record and never inside it, so an import's row, which holds no aisle
 * label, never clears one.
 *
 * **Gotchas**
 *
 * That a label is trimmed is not checked here: the prover does not read a pattern. The edit's own schema
 * (`ItemEdit`) trims it before the server sends it.
 *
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
    S.annotateKey({ description: "Where on the floor it is kept, as an edit gave it; empty when none did" }),
    S.withConstructorDefault(Effect.succeed("")),
    S.withDecodingDefaultTypeKey(Effect.succeed(""))
  )
})

/**
 * The shelf identifier in the item model, with empty text for an unset shelf.
 *
 * @category models
 */
export const Shelf = S.String.check(S.isMaxLength(maxShelfCodeLength)).pipe(
  $I.annotate("Shelf", { description: "The shelf identifier in the item model, with empty text for an unset shelf" })
)
export type Shelf = typeof Shelf.Type
export declare namespace Shelf {
  /**
   * The shelf value encoded in the model.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Shelf data on item state, rows and edit messages. Older records and edits read as unset.
 *
 * @category models
 */
export const heldShelf = () => ({
  shelfCode: Shelf.pipe(
    S.annotateKey({ description: "The shelf identifier; empty when unset" }),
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
