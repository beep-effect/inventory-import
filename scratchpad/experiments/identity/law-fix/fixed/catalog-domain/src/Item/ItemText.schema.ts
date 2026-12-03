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

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * The key a SKU is compared by, as the item's commands take it: the text the contract's `skuKey` gives (no spaces,
 * upper case), bounded and not matched against the SKU's pattern, for the reason `ImportKey` gives.
 *
 * @category models
 * @since 0.0.0
 */
export const SkuKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe($I.annotate("SkuKey", {
  description: "The key a SKU is compared by: the SKU with no spaces, in upper case"
}))
/**
 * The decoded value of `SkuKey`.
 *
 * @category models
 * @since 0.0.0
 */
export type SkuKey = typeof SkuKey.Type
/**
 * The encoded side of `SkuKey`: the same text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace SkuKey {
  export type Encoded = string
}

/**
 * An organization's id as the item's commands take it: the text of the kernel's `OrganizationId`, never empty, so the
 * instance a command names is always one organization's.
 *
 * @category models
 * @since 0.0.0
 */
export const OrganizationKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe($I.annotate("OrganizationKey", {
  description: "The text of an organization's id: one to 64 characters"
}))
/**
 * The decoded value of `OrganizationKey`.
 *
 * @category models
 * @since 0.0.0
 */
export type OrganizationKey = typeof OrganizationKey.Type
/**
 * The encoded side of `OrganizationKey`: the same text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace OrganizationKey {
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
 * @category behavior
 * @since 0.0.0
 */
export const itemKeyOf = (item: { readonly organizationId: string; readonly sku: string }): string =>
  `${item.organizationId}/${item.sku}`

/**
 * The id of the change that made an item's record what it is: a text its sender gives, new for every create and
 * every replace.
 *
 * **Details**
 *
 * A restore puts back the version the replace found, so the import that made that version can still take its own
 * change back. A counter cannot do that: one that restarts would let a late removal naming 1 meet another import's
 * create.
 *
 * @category models
 * @since 0.0.0
 */
export const Version = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe($I.annotate("Version", {
  description: "The id of the change that made an item's record what it is; never a counter"
}))
/**
 * The decoded value of `Version`.
 *
 * @category models
 * @since 0.0.0
 */
export type Version = typeof Version.Type
/**
 * The encoded side of `Version`: the same text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace Version {
  export type Encoded = string
}

/**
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
 * @since 0.0.0
 */
export const Fields = S.String.check(S.isMaxLength(600_000)).pipe($I.annotate("Fields", {
  description: "An item's whole record, as one text"
}))
/**
 * The decoded value of `Fields`.
 *
 * @category models
 * @since 0.0.0
 */
export type Fields = typeof Fields.Type
/**
 * The encoded side of `Fields`: the same text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace Fields {
  export type Encoded = string
}

/**
 * One confirm of an import, as its sender names it: what a take-back names. Bounded, and compared only.
 *
 * @category models
 * @since 0.0.0
 */
export const ConfirmKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe($I.annotate("ConfirmKey", {
  description: "One confirm of an import, as its sender names it"
}))
/**
 * The decoded value of `ConfirmKey`.
 *
 * @category models
 * @since 0.0.0
 */
export type ConfirmKey = typeof ConfirmKey.Type
/**
 * The encoded side of `ConfirmKey`: the same text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ConfirmKey {
  export type Encoded = string
}

/**
 * The number of the file's row an item came from: 1 or more.
 *
 * @category models
 * @since 0.0.0
 */
export const SourceRow = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe($I.annotate("SourceRow", {
  description: "The number of the file's row an item came from"
}))
/**
 * The decoded value of `SourceRow`.
 *
 * @category models
 * @since 0.0.0
 */
export type SourceRow = typeof SourceRow.Type
/**
 * The encoded side of `SourceRow`: the same number.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace SourceRow {
  export type Encoded = number
}

/**
 * Which item of its row an item is, when the row holds several: 0 for a row that holds one.
 *
 * @category models
 * @since 0.0.0
 */
export const SourcePart = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe($I.annotate("SourcePart", {
  description: "Which item of its row this is; 0 when the row holds one"
}))
/**
 * The decoded value of `SourcePart`.
 *
 * @category models
 * @since 0.0.0
 */
export type SourcePart = typeof SourcePart.Type
/**
 * The encoded side of `SourcePart`: the same number.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace SourcePart {
  export type Encoded = number
}
