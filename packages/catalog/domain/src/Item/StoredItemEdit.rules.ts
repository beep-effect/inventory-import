/**
 * Compares the editable fields of a stored item with a proposed edit.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

const sameEditableFields = S.toEquivalence(S.Struct(Struct.omit(ItemEdit.fields, ["revision"])))

/**
 * Whether the stored item already says what the edit says.
 *
 * @category predicates
 */
export const sameAsEdit: {
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
   * import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
   * import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   *
   * const apply = (item: StoredItem, edit: ItemEdit) => sameAsEdit(item, edit)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (item: StoredItem, edit: ItemEdit): boolean
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
   * import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
   * import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   *
   * const apply = (item: StoredItem, edit: ItemEdit) => sameAsEdit(edit)(item)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (edit: ItemEdit): (item: StoredItem) => boolean
} = dual(2, sameEditableFields)
