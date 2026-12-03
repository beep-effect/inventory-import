/**
 * The item a write to the items' rows is of. The one thing not to break: it is the organization's id and the SKU's
 * key with a `/` between, as `itemKeyOf` writes it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { OrganizationKey, SkuKey } from "../ItemText.schema.ts"

/**
 * The item a write is of: its instance's id, its organization and its SKU's key with a `/` between (`itemKeyOf`).
 *
 * @category models
 * @since 0.0.0
 */
export const ItemInstance = S.String.check(S.isMinLength(1), S.isMaxLength(129)).annotate({
  description: "An item's instance: its organization's id and its SKU's key, with a `/` between"
})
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
]).annotate({
  identifier: "ItemInstanceId",
  description: "An item's instance read into its organization's id and its SKU's key"
})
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

const readInstance = S.decodeUnknownOption(ItemInstanceId)

/**
 * The organization an item's instance names: the text before its first `/`, read by `ItemInstanceId`. An instance
 * that does not read as an organization's id and a SKU's key names none; `itemKeyOf` never makes one.
 *
 * @category behavior
 * @since 0.0.0
 */
export const organizationOfItem = (item: ItemInstance): O.Option<ItemInstanceId[0]> =>
  O.map(readInstance(item), ([organizationId]) => organizationId)
