/**
 * The item a write to the items' rows is of. The one thing not to break: it is the organization's id and the SKU's
 * key with a `/` between, as `itemKeyOf` writes it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"
import { OrganizationKey, SkuKey } from "../ItemText.schema.ts"

/**
 * The item a write is of: its instance's id, its organization and its SKU's key with a `/` between (`itemKeyOf`).
 *
 * @category models
 * @since 0.0.0
 */
export const ItemInstance = S.String.check(S.isMinLength(1), S.isMaxLength(129)).pipe($I.annotate("ItemInstance", {
  description: "An item's instance: its organization's id and its SKU's key, with a `/` between"
}))
/**
 * The decoded value of `ItemInstance`.
 *
 * @category models
 * @since 0.0.0
 */
export type ItemInstance = typeof ItemInstance.Type
/**
 * The encoded side of `ItemInstance`: the same text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ItemInstance {
  export type Encoded = string
}

/**
 * An item's instance read into its organization's id and its SKU's key, and written back as the same text
 * (`itemKeyOf`). The organization's id holds no `/`, so a SKU's key with a `/` in it still reads whole.
 *
 * @category models
 * @since 0.0.0
 */
export const ItemInstanceId = S.TemplateLiteralParser([
  OrganizationKey.check(S.isPattern(/^[^/]+$/, { expected: "an organization's id with no /" })),
  "/",
  SkuKey
]).pipe($I.annotate("ItemInstanceId", {
  description: "An item's instance read into its organization's id and its SKU's key"
}))
/**
 * The decoded value of `ItemInstanceId`: the organization's id, the `/` and the SKU's key.
 *
 * @category models
 * @since 0.0.0
 */
export type ItemInstanceId = typeof ItemInstanceId.Type
/**
 * `ItemInstanceId` on the wire: the instance's text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ItemInstanceId {
  export type Encoded = `${string}/${string}`
}

/**
 * The organization an item's instance names: its text before the first `/`. The organization's id holds no `/`
 * (`ItemInstanceId`), so for every instance `itemKeyOf` makes it is the organization `ItemInstanceId` reads. It is
 * total, so `ItemRows` routes every event to a key: an instance with no `/` names itself, and the store, which checks
 * that a write's item is the organization's, dies on it with nothing written.
 *
 * @category behavior
 * @since 0.0.0
 */
export const organizationOfItem = (item: ItemInstance): string => A.headNonEmpty(Str.split(item, "/"))
