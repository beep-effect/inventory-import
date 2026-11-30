/**
 * The item a write to the items' rows is of. The one thing not to break: it is the organization's id and the SKU's
 * key with a `/` between, as `itemKeyOf` writes it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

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
