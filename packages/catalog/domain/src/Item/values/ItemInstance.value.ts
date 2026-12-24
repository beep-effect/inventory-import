/**
 * The item a write to the items' rows is of. The one thing not to break: it is the organization's id and the SKU's
 * key with a `/` between, as `itemKeyOf` writes it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { OrganizationKey, SkuKey, itemKeyOf } from "../ItemText.schema.ts"

/**
 * An item's instance: its organization's id and its SKU's key, with a `/` between
 *
 * **Details**
 *
 * The item a write is of: its instance's id, its organization and its SKU's key with a `/` between (`itemKeyOf`).
 *
 * @see {@link ItemInstance.Encoded} for the item instance supplied as a string
 * @see {@link ItemInstanceId} for the parser for the organization id and SKU key
 * @category models
 */
export const ItemInstance = S.String.check(S.isMinLength(1), S.isMaxLength(129)).pipe(
  $I.annotate("ItemInstance", {
    description: "An item's instance: its organization's id and its SKU's key, with a `/` between"
  })
)
export type ItemInstance = typeof ItemInstance.Type
export declare namespace ItemInstance {
  /**
   * The `ItemInstance` shape as it is encoded.
   *
   * @see {@link ItemInstance} for the schema that checks the item instance supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * An item's instance read into its organization's id and its SKU's key
 *
 * **Details**
 *
 * An item's instance read into its organization's id and its SKU's key, and written back as the same text
 * (`itemKeyOf`). The organization's id holds no `/`, so a SKU's key with a `/` in it still reads whole.
 *
 * @see {@link ItemInstanceId.Encoded} for the organization id and SKU key joined by a slash
 * @see {@link ItemInstance} for the length limits on the instance text
 * @category models
 */
export const ItemInstanceId = S.TemplateLiteralParser([
  OrganizationKey.check(S.isPattern(/^[^/]+$/, { expected: "an organization's id with no /" })),
  "/",
  SkuKey
]).pipe(
  $I.annotate("ItemInstanceId", {
    description: "An item's instance read into its organization's id and its SKU's key"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type ItemInstanceId = typeof ItemInstanceId.Type
export declare namespace ItemInstanceId {
  /**
   * The `ItemInstanceId` shape as it is encoded.
   *
   * @see {@link ItemInstanceId} for the schema that checks the organization id and SKU key joined by a slash
   * @category models
   */
  export type Encoded = `${string}/${string}`
}

/**
 * The organization an item's instance names: its text before the first `/`. The organization's id holds no `/`
 * (`ItemInstanceId`), so for every instance `itemKeyOf` makes it is the organization `ItemInstanceId` reads. It is
 * total, so `ItemRows` routes every event to a key: an instance with no `/` names itself, and the store, which checks
 * that a write's item is the organization's, dies on it with nothing written.
 *
 * @category getters
 */
export const organizationOfItem = (item: ItemInstance): string => A.headNonEmpty(Str.split(item, "/"))

/**
 * The instance of an organization's item with the given SKU key, as the `Item` aggregate keys it (`itemKeyOf`)
 *
 * **Details**
 *
 * For a caller outside the model that holds an organization and a SKU's key and must name the item's instance.
 *
 * **Example** (Naming an item's instance)
 *
 * ```ts
 * import { itemInstanceOf } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
 *
 * itemInstanceOf({ organizationId: "org-1", sku: "shh-9574" }) // => "org-1/shh-9574"
 * ```
 *
 * @category constructors
 */
export const itemInstanceOf = (item: { readonly organizationId: string; readonly sku: string }): string =>
  itemKeyOf(item)
